# Certification management

List, create, update and delete are available under /api/profile/certifications. The model requires name and issuer. Expiry may be omitted or explicitly null. URLs must be HTTP(S) without embedded credentials. Date ordering is validated before commit.

Example POST body `{"name":"Example Certificate","issuer":"Fictional Guild","credentialId":"0001","expiryDate":null}`. The returned credential ID retains leading zeros.
