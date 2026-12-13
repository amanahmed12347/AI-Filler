# Privacy and serialization

Default hydrated document serialization maps publicId to id, formats UTC instants as ISO strings and omits internal IDs, __v, profile references, singleton keys, storage keys and ethnicity preferences. Date-only strings retain their stored precision. The authorized local profile DTO retains editable facts such as explicitly supplied DOB. Purpose-specific extension and AI projections remain for their respective phases.

Photo and resume storage keys and the private ethnicity object are excluded from default Mongoose selection. Even a hydrated document with those fields explicitly selected is redacted by default toJSON and toObject. The separate private DTO exposes only consent, the opted-in value and update time to authorized callers. The write helper requires an explicit consent flag and clears the value on opt-out.

Future controllers must serialize hydrated documents through the public DTO and sanitize errors. Raw MongoDB results, lean results and transform-disabled objects are internal. No raw records or private preferences are logged by the persistence layer.
