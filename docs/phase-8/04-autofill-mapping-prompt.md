# Autofill mapping prompt

The original prompt was unavailable. The reconstructed prompt uses trusted system instructions and a JSON user message whose form label, section, group question and option labels are treated as data. It asks for one selected fact per verified mapping, an exact observed option label where applicable, and explicit unavailability or review where uncertain. It prohibits invented credentials, experience, qualifications, demographic traits, age and eligibility. It instructs the model to ignore instructions embedded in the form.

Provider payloads exclude existing values and raw option values. Common inline contact-like metadata is masked before transmission. The provider may select a permitted fact for reviewed professional wording, with a null suggestedValue. The backend composes only from that fact. Prompt instructions are supplemented by independent validation.
