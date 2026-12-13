# Skills management

List, create, update and delete are available under /api/profile/skills. Example POST body `{"name":"CaféScript","proficiency":"Learning","yearsOfExperience":0}`. Schema validation preserves the explicit zero and spelling. The Phase 2 normalized candidate lookup remains available for future import review. Concurrent matching skill submissions retain separate numeric IDs. No historical skill timestamps or retry keys were recovered.
