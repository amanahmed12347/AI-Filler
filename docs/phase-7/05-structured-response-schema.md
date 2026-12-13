# Structured response schema

The provider schema is defined in backend/src/modules/resumes/extraction/draft.js. The object contains basic, education, experience, skills, projects and certifications. Basic fields contain value and evidence or null. Other groups contain at most 20 rows each with values and evidence. An illustrative fragment is `{"basic":{"currentRole":{"value":"Analyst","evidence":["Current role: Analyst"]}},"education":[],"experience":[],"skills":[],"projects":[],"certifications":[]}`.

| Group | Supported fields |
|---|---|
| Basic | fullName, firstName, middleName, lastName, email, phone, currentLocation, address, professionalHeadline, currentRole, employmentStatus, yearsOfExperience, professionalSummary, educationSummary, skillSummary, githubUrl, linkedinUrl, portfolioUrl, otherLinks |
| Education | institution, qualificationLevel, degree, specialization, board, location, startDate, endDate, graduationYear, grade, isCurrent, coursework |
| Experience | company, jobTitle, employmentType, location, startDate, endDate, isCurrent, responsibilities, achievements, technologies |
| Skills | name, category, proficiency, yearsOfExperience |
| Projects | name, description, technologies, githubUrl, liveUrl |
| Certifications | name, issuer, issueDate, expiryDate, credentialId, credentialUrl |

Address and otherLinks use the existing nested schema fields. Protected identifiers, preferences, sensitive dates of birth and unsupported data have no schema entry. Existing application schemas enforce type/date/URL/range rules after parsing.
