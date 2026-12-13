# Model inventory

| Logical entity | Mongoose representation | Storage |
|---|---|---|
| UserProfile | Root model | userprofiles |
| Education | Owned model | educations |
| WorkExperience | Owned model | workexperiences |
| Skill | Owned model | skills |
| Project | Embedded document schema | UserProfile.projects |
| Certification | Owned model | certifications |
| JobPreferences | Owned singleton model | jobpreferences |
| Resume | Owned metadata model | resumes |

The seven registered models plus the embedded Project schema cover eight logical entities. public_id_sequences is internal counter infrastructure. `createPersistence(connection)` registers the models and awaits collection, index and counter initialization. Importing modules does not open a connection or start a server. Phase 3 will connect the persistence initializer to business routes.

[Field inventory](02-field-mapping-and-schema-design.md) · [Relationships](03-database-relationships.md)
