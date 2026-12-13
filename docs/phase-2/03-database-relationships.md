# Database relationships

Education, WorkExperience, Skill, Certification and Resume reference the profile's internal ObjectId. JobPreferences uses the same reference with a unique index. Projects inherit ownership from their parent document. The profile patch preserves existing projects when omitted. An explicit replacement preserves supplied order and existing IDs, issues IDs for new rows and rejects duplicate, missing-owner or previously removed IDs supplied as existing rows.

`withProfileWrite` scopes reads and writes by internal owner after resolving the numeric profile ID in a transaction. Direct Mongoose operations can bypass this contract. MongoDB indexes enforce uniqueness and Mongoose validates document shape, while the persistence facade enforces profile existence and serializes writes with profile deletion.

The database cascade removes six referenced collections' metadata and the profile in the same transaction. Embedded projects disappear with the profile. The filesystem cascade and durable staging for resumes and photos remain for their respective phases.
