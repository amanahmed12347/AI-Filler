# Field mapping and schema design

Standalone models have required positive integer publicId, internal ObjectId _id and concurrency version __v. Owned models require immutable ObjectId profileId. Project has publicId and no separate ObjectId. Unspecified optional scalars have no default. Strings preserve Unicode and leading zeros and trim surrounding whitespace. General limits are 200 characters for text, 4,000 for summaries and descriptions, 2,048 for URLs and 50 entries per list unless noted.

| Entity | Required or defaulted fields | Optional fields |
|---|---|---|
| UserProfile | fullName or firstName plus lastName to build it, singletonKey local, revision 0, createdAt and updatedAt UTC instants, otherLinks and projects default [] | firstName, middleName, lastName, email (254), phone (40), currentLocation, address {line1,line2,city,region,postalCode,country}, dateOfBirth (past date), professionalHeadline, currentRole, yearsOfExperience (nonnegative decimal), employmentStatus, professionalSummary, educationSummary, skillSummary, githubUrl, linkedinUrl, portfolioUrl, photo {storageKey,contentType,size,updatedAt}. Each otherLinks row requires label and URL. |
| Education | institution, isCurrent false, coursework [] | qualificationLevel, degree, specialization, board, location, startDate, endDate, graduationYear (four-digit integer), grade |
| WorkExperience | company, jobTitle, isCurrent false, responsibilities [], achievements [], technologies [] | employmentType, location, startDate, endDate |
| Skill | name | category, proficiency, yearsOfExperience (nonnegative decimal) |
| Project | name, technologies [] | description, githubUrl, liveUrl |
| Certification | name and issuer | issueDate, expiryDate, credentialId (string), credentialUrl |
| JobPreferences | desiredJobTitles [], employmentTypes [], workModes [], preferredLocations [] | salary {min,max,currency}, noticePeriodDays (nonnegative safe integer), availabilityDate, willingToRelocate, willingToTravel, workAuthorization (string), requiresSponsorship, notes, private ethnicityPreference {optIn default false,value,updatedAt} |
| Resume | originalFilename, storageKey, contentType (PDF or DOCX MIME), sizeBytes (1–10,485,760), uploadedAt (UTC instant, defaults to now), isPrimary false | No additional supported metadata |

Education and employment accept YYYY-MM or YYYY-MM-DD. DOB, availability and certification dates use YYYY-MM-DD. UTC timestamps serialize separately as full ISO strings. Photo metadata uses JPEG/PNG and a 5 MiB maximum from Phase 0 security proposals. Store resume and photo metadata only.
