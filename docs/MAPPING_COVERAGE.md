# Autofill mapping coverage

Last verified December 13, 2026 against the local working copy. This document describes what the direct autofill engine can recognise, what it deliberately refuses, and how a saved MongoDB value becomes a verified on-page value.

The engine supports the synthetic fixtures in this repository. It does not claim compatibility with every recruitment site. Unsupported or uncertain controls are reported instead of guessed.

## Pipeline

1. The content script scans one document, its supported open shadow roots and accessible same-origin frames.
2. Each eligible control is described with its tag, type, name, id, role, labels, accessible name, placeholder, autocomplete, section, required flag, options, current value, visibility and document position.
3. The extension sends one field at a time to `POST /api/autofill/analyze`.
4. The backend normalises the label and metadata, resolves an exact canonical property, loads only the permitted saved facts and returns a local mapping.
5. Only a unique, exact, locally verified saved value is written. Weak category matches and generated text wait for explicit AI authorisation and user review.
6. After each write the content script re-checks identity, visibility, options, validity and the retained value before the queue advances.

The queue is single-write. It does not map or write the whole form in parallel.

## Saved-model coverage

| Source | Mapped properties | Deliberately not filled |
| --- | --- | --- |
| `UserProfile` | Name parts, email, phone, current location, address parts, headline, current role, experience years, employment status, summaries, GitHub, LinkedIn, portfolio, projects, labelled social links | `dateOfBirth`, photo bytes, internal ids, revisions, timestamps, private preferences |
| `Education` | Institution, degree, qualification level, specialization, graduation year, grade, board, location, start/end dates, coursework | Internal ids and ordering metadata |
| `WorkExperience` | Company, job title, current role, start/end dates, location, employment type, responsibilities, achievements, technologies | Internal ids and ordering metadata |
| `Skill` | Name, category, proficiency | Per-skill years are not exposed as a generic year field |
| `Certification` | Name, issuer, issue date, expiry date, credential URL, credential id | Internal ids and ordering metadata |
| `JobPreferences` | Desired titles, employment types, work modes, preferred locations, notice period, availability date, relocation, travel | Salary, work authorization, sponsorship, ethnicity opt-in, private notes |
| `Resume` | Nothing | File upload is always manual |
| `Photo` | Nothing | Image upload is always manual |

`projects` and `otherLinks` are embedded in `UserProfile`, not separate collections. Project fields and labelled social links are mapped through the profile projection.

### Excluded by design

- Passwords, payment, salary, banking, government identifiers, date of birth, age, demographic answers, work authorization, sponsorship, criminal/background questions, legal agreements, consent, signatures and captcha.
- File and photo uploads, submit and reset buttons, hidden tracking inputs, disabled, read-only and busy controls.
- Closed shadow roots, cross-origin frames, multi-select controls without a supported group model, and widgets that expose no stable accessible options.
- Duplicate or ambiguous bindings where one control has several labels or an id is repeated.
- Fields that already contain a value. The existing value is preserved and reported.

## Normalisation

Both the page label and every registry alias pass through the same rules:

- Unicode NFC, lower case, collapsed whitespace.
- Asterisks, `(required)`, `(optional)`, `[required]`, `[optional]`, and standalone required/optional words are removed anywhere in the label.
- Leading instructions such as `Enter`, `Type`, `Provide` and `Add` plus a trailing `field` or `input` are removed.
- `camelCase`, `snake_case` and `kebab-case` are split into words.
- Brackets and punctuation are treated as separators. Letters with accents are preserved, so Unicode names do not lose characters.
- Exact lookup is performed after normalisation, never on the raw visible text.

## Canonical aliases

There are 65 canonical keys and 374 registered alias strings. The table lists the normalised alias form. Common punctuation and marker variants normalise to the same entry.

| Canonical key | Aliases (normalized) |
| --- | --- |
| fullName | full name, fullname, applicant name, candidate name, applicant full name, your name, your full name, name |
| firstName | first name, firstname, given name, givenname, forename, fname, first |
| middleName | middle name, middlename, middle initial, additional name, mname |
| lastName | last name, lastname, surname, family name, familyname, lname, last |
| email | email, email address, emailaddress, e mail, e mail address, contact email, email id, e mail id, primary email, work email, personal email |
| phone | phone, phone number, phonenumber, telephone, telephone number, mobile, mobile number, mobilenumber, contact number, contact phone, cell phone, cellphone, cell, phone no, tel |
| currentLocation | current location, currentlocation, current city, currentcity, city of residence, residential city, present location, current residence, where do you currently live, location |
| city | city, town, city name |
| region | state, province, region, state province |
| country | country, country of residence |
| postalCode | zip, zip code, postal code, postcode |
| line1 | address, street address, address line 1, addressline1, mailing address, home address, street |
| line2 | address line 2, addressline2, apartment, apartment suite, suite, unit |
| professionalHeadline | professional headline, headline, professional tagline, tagline, professional title |
| currentRole | current role, current job title, current position, present role, present job title, current designation, current job role, present designation |
| jobTitle | job title, jobtitle, position title, role, designation, title |
| company | company, company name, employer, employer name, current employer, current company, present company, present employer, present organization, organization, organisation, workplace |
| yearsOfExperience | years of experience, year of experience, total experience, experience years, years experience, total years of experience, work experience years |
| employmentStatus | employment status, current employment status, employment state |
| professionalSummary | professional summary, profile summary, career summary, personal summary, professional bio, bio, about you, about me, summary |
| educationSummary | education summary |
| skillSummary | skill summary, skills summary, skills overview |
| skillCategory | skill category, skill categories |
| proficiency | proficiency, skill level, proficiency level |
| githubUrl | github, github url, github profile, github link, github profile url, git hub, git hub url, git hub profile, git hub link, git hub profile url |
| linkedinUrl | linkedin, linkedin url, linkedin profile, linkedin link, linkedin profile url, linked in, linked in url, linked in profile, linked in link, linked in profile url |
| portfolioUrl | portfolio, portfolio url, portfolio link, portfolio website, personal website, personal site, website, website url, other website, other website url, web portfolio, work samples |
| institution | institution, institution name, school, school name, university, university name, college, college name, institute, institute name, educational institution, alma mater |
| degree | degree, degree name, educational qualification, qualification, qualification name |
| qualificationLevel | education level, qualification level, highest qualification, highest education, education qualification |
| specialization | major, specialization, specialisation, field of study, stream, subject, concentration |
| graduationYear | graduation year, year of graduation, passing year, year passed, completion year |
| grade | grade, gpa, cgpa, percentage, marks, score, academic score |
| board | education board, examination board, board of education, board |
| educationLocation | school location, university location, college location, institution location, education location |
| educationStart | education start date, degree start date, school start date, college start date |
| educationEnd | education end date, degree end date, school end date, college end date |
| workStart | employment start date, job start date, work start date, company start date |
| workEnd | employment end date, job end date, work end date, company end date |
| workLocation | employer location, job location, work location, office location, company location |
| responsibilities | responsibilities, job responsibilities, key responsibilities, duties, work duties, role responsibilities |
| achievements | achievements, key achievements, accomplishments, work achievements |
| workTechnologies | work technologies, employment technologies, technologies used at work |
| coursework | coursework, relevant coursework, courses, coursework topics |
| employmentType | current employment type, employment type, job type, work type |
| skill | skill, skills, technical skill, technical skills, key skill, key skills, professional skill, professional skills, core competency, core competencies, competency, competencies, programming language, programming languages, technologies, technology, tech stack, areas of expertise, expertise |
| project | project, project name, portfolio project |
| projectUrl | project url, live project url, project link, live url |
| projectDescription | project description, project summary |
| projectTechnology | project technology, project technologies, project stack, technologies used |
| projectRepository | project repository, project github url, repository url, repo url |
| certificate | certification, certifications, certification name, certificate, certificate name |
| issuer | issuer, certification issuer, certificate issuer, issued by |
| issueDate | certification issue date, certificate issue date, issue date |
| expiryDate | certification expiry date, certificate expiry date, expiry date, expiration date |
| credentialUrl | certification url, certificate url, credential url, verification url |
| credentialId | certification id, certificate id, credential id, license number, certificate number |
| desiredJobTitles | desired job title, desired role, preferred role, preferred job title, target role, target job title, job title desired |
| employmentTypes | preferred employment type, employment preference, preferred job type, job type preference |
| workModes | preferred work mode, preferred work arrangement, work arrangement, work mode, work style, remote hybrid preference |
| preferredLocations | preferred location, preferred job location, preferred work location, preferred city, desired location, job location preference, location preference, locations preferred |
| noticePeriodDays | notice period days, notice period in days, notice period, availability notice |
| availabilityDate | availability date, available to start, available start date, date available, earliest start date |
| willingToRelocate | willing to relocate, are you willing to relocate, open to relocation, relocation |
| willingToTravel | willing to travel, are you willing to travel, open to travel |

## Matching hierarchy

1. A conflicting `autocomplete` token versus the visible label blocks the field for review.
2. Exact canonical label or accessible name.
3. Exact `autocomplete` token.
4. Exact HTML `name` or `id`.
5. Exact placeholder.
6. Section context for generic labels such as `Name` and `Location`. Examples: `Name` under `Projects` maps a project name; `Location` under `Education` maps the education location; `Job location` under application preferences maps a preferred location.
7. Social label matching for a URL field whose label is `<label> profile` or `<label> URL`.
8. A single weak category match. Weak matches are never written directly; they may be sent to authorised AI review.
9. Optional authorised AI with Gemini primary and OpenRouter free fallback. Generated text and AI matches require explicit user review and a fresh local read before writing.

If two categories match, or the saved model has several possible facts, the field becomes `NEEDS_REVIEW`. If no alias matches, it becomes `NOT_AVAILABLE`. Missing saved data is reported separately from an unknown field.

## Value formats and options

| Control | Accepted saved value |
| --- | --- |
| `text`, `search`, `textarea`, `contenteditable` | Non-empty plain text up to 1,000 characters; markup and dangerous URI prefixes are refused |
| `email` | One address matching `name@example.tld` |
| `tel` | Digits with optional `+`, spaces, dots, parentheses and hyphens |
| `url` | `http://` or `https://` only |
| `number` | Finite number |
| `date` | `YYYY-MM-DD` |
| `month` | `YYYY-MM` |
| native select, radio group, checkbox group, ARIA listbox | Exact option value or exact option label, unique on the page |
| boolean preferences | `Yes` or `No`, matching an exact option when the control is a choice |

For choices, the option list is captured at scan time. A write is refused if the option set, option labels, option values or selected state changed.

## Context restrictions

- `Current company` uses only a `WorkExperience` row with `isCurrent: true`. Past employment is never treated as current.
- `Current job title` and `currentRole` follow the same current-employer rule.
- Summary and experience questions are scoped to the profile owner. Sections mentioning references, referees, emergency contacts, dependents, guardians or recruiters are refused.
- Questions about the company being applied to, the role being sought, or the application target are not saved profile facts.
- Generic `Location` and `Name` labels require section context when the section indicates work, education, projects, skills or certifications. Without that context, the canonical default is used only when it is exact and unambiguous.
- Repeated project, education, work or certification entries produce several candidate facts. They are not written unless one option can be selected uniquely.

## Verification and diagnostics

Each row reports the outcome and a reason. The extension distinguishes:

- `Unknown field` — no permitted profile source matches.
- `Missing value` — the field was recognised but the profile has no saved value.
- `Ambiguity` — several facts or categories could apply.
- `Invalid value` — the saved value does not fit the control type or option set.
- `Unsupported control` — hidden, disabled, read-only, upload, password or otherwise unsupported.
- `Write failure` — the live page rejected the write.
- `Verification failure` — the value did not survive after rendering.
- `Review` — AI or manual confirmation is required.
- `Existing value preserved` — the field already contained a user value.

Diagnostics include the match strategy (`label`, `autocomplete`, `name`, `placeholder`, `context`, `weak`, `social`, `generated`, `conflict`), the candidate canonical key, the direct status and the AI status. The active field receives a temporary outline and `data-ai-filler-active` attribute, is scrolled into view when needed, and is restored at the end. Focus is not stolen.

## Test fixtures and observed diagnostics

| Fixture | Controls scanned | Verified direct writes | Notable coverage |
| --- | --- | --- | --- |
| `test-pages/recruitment-runtime.html` | 17 rows | 13 | Native select, ARIA combobox, dynamic city, prefilled email, contenteditable, open shadow root, same-origin iframe |
| `test-pages/lever-mapping-runtime.html` | 44 rows | 10 | Required markers, current and past employer, conditional title, prefilled URLs, disabled, read-only, restricted age, duplicate labels, hidden tracking inputs |
| `test-pages/lever-screenshot-runtime.html` | 44 rows | 7 | Screenshot-shaped Lever layout, prefilled links, hidden metadata, disclosure of a current job title, restricted and duplicate controls |

Scanned rows include intentionally skipped hidden tracking inputs and unsupported controls, so the row count is larger than the number of editable fields.

Positive examples: `Full name* (required)`, `E-mail`, `Contact number`, `Current city`, `Present company`, `College name`, `Degree name`, `Key skills`, `LinkedIn Profile`, `GitHub Link`, `Other website`, `Desired location`.

Negative examples: `Date of birth`, `Age`, `Work authorization`, `Are you legally authorized to work?`, `Upload résumé`, a password field, a disabled phone field, a read-only location field, a file input, a duplicated label binding, and a closed ARIA widget with no options.

## Limitations

- Only controls visible in the top document, supported open shadow roots and same-origin iframes are in scope. Closed shadow roots and cross-origin frames are not.
- Custom widgets must expose stable roles, accessible names, option values and selection state. Fully canvas-based or unlabelled widgets are reported unsupported.
- React controlled inputs use the native value setter plus `input` and `change` events. A component that ignores those events cannot be verified and will not be reported as filled.
- Multi-value controls such as multi-select or free-text tag entry are not filled automatically.
- AI can only propose values from permitted saved facts and explicit review is required. Live provider quality and live third-party site behavior remain outside automated verification.
