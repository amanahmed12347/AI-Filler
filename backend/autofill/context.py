"""Field classification and permitted profile-context gathering for autofill."""
from __future__ import annotations

import json
import math

import regex

from autofill.fields import exclusion, normalize, words
from core import repository
from core.exceptions import fail
from core.mongo import get_state

REGISTRY = {
    "fullName": ["full name", "fullname", "applicant name", "candidate name", "applicant full name", "your name", "your full name", "name"],
    "firstName": ["first name", "firstname", "given name", "givenname", "forename", "fname", "first"],
    "middleName": ["middle name", "middlename", "middle initial", "additional name", "mname"],
    "lastName": ["last name", "lastname", "surname", "family name", "familyname", "lname", "last"],
    "email": ["email", "email address", "emailaddress", "e mail", "e mail address", "contact email", "email id", "e mail id", "primary email", "work email", "personal email"],
    "phone": ["phone", "phone number", "phonenumber", "telephone", "telephone number", "mobile", "mobile number", "mobilenumber", "contact number", "contact phone", "cell phone", "cellphone", "cell", "phone no", "tel"],
    "currentLocation": ["current location", "currentlocation", "current city", "current city of residence", "current location city", "currentcity", "city of residence", "residential city", "present location", "current residence", "where do you currently live", "location"],
    "city": ["city", "town", "city name"],
    "region": ["state", "province", "region", "state province"],
    "country": ["country", "country of residence"],
    "postalCode": ["zip", "zip code", "postal code", "postcode"],
    "line1": ["address", "street address", "address line 1", "addressline1", "mailing address", "home address", "street"],
    "line2": ["address line 2", "addressline2", "apartment", "apartment suite", "suite", "unit"],
    "professionalHeadline": ["professional headline", "headline", "professional tagline", "tagline", "professional title"],
    "currentRole": ["current role", "current job title", "current position", "present role", "present job title", "current designation", "current job role", "present designation"],
    "jobTitle": ["job title", "jobtitle", "position title", "role", "designation", "title"],
    "company": ["company", "company name", "employer", "employer name", "current employer", "current company", "present company", "present employer", "present organization", "organization", "organisation", "workplace"],
    "yearsOfExperience": ["years of experience", "year of experience", "total experience", "experience years", "years experience", "total years of experience", "work experience years"],
    "employmentStatus": ["employment status", "current employment status", "employment state"],
    "professionalSummary": ["professional summary", "profile summary", "career summary", "personal summary", "professional bio", "bio", "about you", "about me", "summary"],
    "educationSummary": ["education summary"],
    "skillSummary": ["skill summary", "skills summary", "skills overview"],
    "skillCategory": ["skill category", "skill categories"],
    "proficiency": ["proficiency", "skill level", "proficiency level"],
    "githubUrl": ["github", "github url", "github profile", "github link", "github profile url", "git hub", "git hub url", "git hub profile", "git hub link", "git hub profile url"],
    "linkedinUrl": ["linkedin", "linkedin url", "linkedin profile", "linkedin link", "linkedin profile url", "linked in", "linked in url", "linked in profile", "linked in link", "linked in profile url"],
    "portfolioUrl": ["portfolio", "portfolio url", "portfolio link", "portfolio website", "personal website", "personal site", "website", "website url", "other website", "other website url", "web portfolio", "work samples"],
    "institution": ["institution", "institution name", "school", "school name", "university", "university name", "college", "college name", "institute", "institute name", "educational institution", "alma mater"],
    "degree": ["degree", "degree name", "educational qualification", "qualification", "qualification name"],
    "qualificationLevel": ["education level", "qualification level", "highest qualification", "highest education", "education qualification"],
    "specialization": ["major", "specialization", "specialisation", "field of study", "stream", "subject", "concentration"],
    "graduationYear": ["graduation year", "year of graduation", "passing year", "year passed", "completion year"],
    "grade": ["grade", "gpa", "cgpa", "percentage", "marks", "score", "academic score"],
    "board": ["education board", "examination board", "board of education", "board"],
    "educationLocation": ["school location", "university location", "college location", "institution location", "education location"],
    "educationStart": ["education start date", "degree start date", "school start date", "college start date"],
    "educationEnd": ["education end date", "degree end date", "school end date", "college end date"],
    "workStart": ["employment start date", "job start date", "work start date", "company start date"],
    "workEnd": ["employment end date", "job end date", "work end date", "company end date"],
    "workLocation": ["employer location", "job location", "work location", "office location", "company location"],
    "responsibilities": ["responsibilities", "job responsibilities", "key responsibilities", "duties", "work duties", "role responsibilities"],
    "achievements": ["achievements", "key achievements", "accomplishments", "work achievements"],
    "workTechnologies": ["work technologies", "employment technologies", "technologies used at work"],
    "coursework": ["coursework", "relevant coursework", "courses", "coursework topics"],
    "employmentType": ["current employment type", "employment type", "job type", "work type"],
    "skill": ["skill", "skills", "technical skill", "technical skills", "key skill", "key skills", "professional skill", "professional skills", "core competency", "core competencies", "competency", "competencies", "programming language", "programming languages", "technologies", "technology", "tech stack", "areas of expertise", "expertise"],
    "project": ["project", "project name", "portfolio project"],
    "projectUrl": ["project url", "live project url", "project link", "live url"],
    "projectDescription": ["project description", "project summary"],
    "projectTechnology": ["project technology", "project technologies", "project stack", "technologies used"],
    "projectRepository": ["project repository", "project github url", "repository url", "repo url"],
    "certificate": ["certification", "certifications", "certification name", "certificate", "certificate name"],
    "issuer": ["issuer", "certification issuer", "certificate issuer", "issued by"],
    "issueDate": ["certification issue date", "certificate issue date", "issue date"],
    "expiryDate": ["certification expiry date", "certificate expiry date", "expiry date", "expiration date"],
    "credentialUrl": ["certification url", "certificate url", "credential url", "verification url"],
    "credentialId": ["certification id", "certificate id", "credential id", "license number", "certificate number"],
    "desiredJobTitles": ["desired job title", "desired role", "preferred role", "preferred job title", "target role", "target job title", "job title desired"],
    "employmentTypes": ["preferred employment type", "employment preference", "preferred job type", "job type preference"],
    "workModes": ["preferred work mode", "preferred work arrangement", "work arrangement", "work mode", "work style", "remote hybrid preference"],
    "preferredLocations": ["preferred location", "preferred job location", "preferred work location", "preferred city", "preferred job city", "preferred work city", "preferred locations", "preferred job locations", "desired location", "job location preference", "location preference", "locations preferred"],
    "noticePeriodDays": ["notice period days", "notice period in days", "notice period", "availability notice"],
    "availabilityDate": ["availability date", "available to start", "available start date", "date available", "earliest start date"],
    "willingToRelocate": ["willing to relocate", "are you willing to relocate", "open to relocation", "relocation"],
    "willingToTravel": ["willing to travel", "are you willing to travel", "open to travel"],
}

_REQUIRED_MARKERS = regex.compile(r"[*✱✳]", regex.U)
_MARKER_WORDS = regex.compile(r"\b(?:required|optional)\b", regex.I | regex.U)
_LEADING = regex.compile(r"^(?:please\s+)?(?:enter|type|provide|add)\s+(?:your\s+)?", regex.I | regex.U)
_TRAILING_FIELD = regex.compile(r"\b(?:field|input)\s*$", regex.I | regex.U)
_SAFE = regex.compile(r"[^\p{L}\p{N}+#. ]", regex.U)
_SPACES = regex.compile(r"\s+", regex.U)


def normalize_label(value) -> str:
    if not isinstance(value, str):
        return ""
    return _SPACES.sub(
        " ",
        _SAFE.sub(
            " ",
            _TRAILING_FIELD.sub(
                "",
                _LEADING.sub(
                    "",
                    _MARKER_WORDS.sub(
                        " ", _REQUIRED_MARKERS.sub(" ", words(value).replace("(", " ").replace(")", " ").replace("[", " ").replace("]", " ").replace("{", " ").replace("}", " "))
                    ),
                ),
            ),
        ),
    ).strip()


ALIASES = {}
for _key, _values in REGISTRY.items():
    for _value in _values:
        _alias = normalize_label(_value)
        if not _alias:
            continue
        if _alias in ALIASES and ALIASES[_alias] != _key:
            raise RuntimeError("Ambiguous autofill alias: " + _alias)
        ALIASES[_alias] = _key

AUTOCOMPLETE = {
    "name": "fullName", "given-name": "firstName", "additional-name": "middleName",
    "family-name": "lastName", "email": "email", "tel": "phone", "address-level2": "city",
    "address-level1": "region", "postal-code": "postalCode", "country-name": "country",
    "address-line1": "line1", "address-line2": "line2", "organization": "company",
    "organization-title": "jobTitle",
}
DIRECT_PROFILE = [
    "fullName", "firstName", "middleName", "lastName", "email", "phone", "currentLocation",
    "professionalHeadline", "currentRole", "yearsOfExperience", "employmentStatus", "professionalSummary",
    "educationSummary", "skillSummary", "githubUrl", "linkedinUrl", "portfolioUrl",
]
ADDRESS_KEYS = ["line1", "line2", "city", "region", "postalCode", "country"]
PREFERENCE_KEYS = ["desiredJobTitles", "employmentTypes", "workModes", "preferredLocations",
                   "noticePeriodDays", "availabilityDate", "willingToRelocate", "willingToTravel"]
GROUPS = {
    "Education": ["institution", "degree", "qualificationLevel", "specialization", "graduationYear", "grade",
                  "board", "educationLocation", "educationStart", "educationEnd", "coursework"],
    "WorkExperience": ["company", "jobTitle", "currentRole", "workStart", "workEnd", "workLocation", "employmentType",
                       "responsibilities", "achievements", "workTechnologies"],
    "Skill": ["skill", "skillCategory", "proficiency"],
    "Certification": ["certificate", "issuer", "issueDate", "expiryDate", "credentialUrl", "credentialId"],
}
COLUMN_NAMES = {
    "currentRole": "jobTitle", "skill": "name", "skillCategory": "category", "certificate": "name",
    "workStart": "startDate", "workEnd": "endDate", "workTechnologies": "technologies",
    "educationStart": "startDate", "educationEnd": "endDate", "educationLocation": "location", "workLocation": "location",
}
PROJECT_COLUMNS = {
    "project": "name", "projectUrl": "liveUrl", "projectDescription": "description",
    "projectTechnology": "technologies", "projectRepository": "githubUrl",
}
WEAK = [
    (regex.compile(r"\b(?:e ?mail|contact mail)\b", regex.U), "email"),
    (regex.compile(r"\b(?:phone|telephone|mobile)\b", regex.U), "phone"),
    (regex.compile(r"\blinked ?in\b", regex.U), "linkedinUrl"),
    (regex.compile(r"\bgit ?hub\b", regex.U), "githubUrl"),
    (regex.compile(r"\b(?:portfolio|personal website|other website)\b", regex.U), "portfolioUrl"),
    (regex.compile(r"\b(?:university|school|college|institution)\b", regex.U), "institution"),
    (regex.compile(r"\b(?:employer|company|organization|organisation)\b", regex.U), "company"),
    (regex.compile(r"\bjob title\b", regex.U), "jobTitle"),
    (regex.compile(r"\b(?:skills?|competenc\w*|programming languages?)\b", regex.U), "skill"),
    (regex.compile(r"\bprojects?\b", regex.U), "project"),
    (regex.compile(r"\bcertifications?\b", regex.U), "certificate"),
    (regex.compile(r"\bwork (?:mode|arrangement)\b", regex.U), "workModes"),
    (regex.compile(r"\bnotice period\b", regex.U), "noticePeriodDays"),
    (regex.compile(r"\b(?:location|city)\b", regex.U), "currentLocation"),
    (regex.compile(r"\b(?:degree|qualification)\b", regex.U), "degree"),
]
_REFERENCES = regex.compile(
    r"\b(?:references?|referee|emergency contact|dependents?|guardian|recruiter)\b", regex.U
)
_INSTRUCTION = regex.compile(r"\b(?:describe|summarize|summarise|tell us|explain|list)\b", regex.U)
_PROJECT_WORD = regex.compile(r"\bprojects?\b", regex.U)
_TARGET = regex.compile(r"\b(?:experience with|experience using|skills in|skills with)\s+(.+?)[?.!]*$", regex.U)
_TECHNICAL = regex.compile(r"\b(?:technical|programming|skills?)\b", regex.U)
_PROFESSIONAL = regex.compile(r"\b(?:professional|background|experience|employment)\b", regex.U)
_WORK_SECTION = regex.compile(r"\b(?:work|employment|experience|employer)\b", regex.U)
_EDU_SECTION = regex.compile(r"\b(?:education|school|college|university|academic)\b", regex.U)
_APP_SECTION = regex.compile(r"\b(?:application|preference|preferred|job search)\b", regex.U)
_PROJECT_SECTION = regex.compile(r"\bprojects?\b", regex.U)
_CERT_SECTION = regex.compile(r"\b(?:certificat\w*|licen[cs]\w*)\b", regex.U)
_SKILL_SECTION = regex.compile(r"\b(?:skills?|competenc)", regex.U)
_CURRENT = regex.compile(r"\bcurrent\b", regex.U)
_APPLY_TARGET = regex.compile(
    r"\b(?:position|role|title)\s+(?:applying|sought)\b|\b(?:company|employer)\s+(?:applying|applied)\b",
    regex.U,
)
_SOCIAL = regex.compile(r"^(.+) (?:url|profile link)$", regex.U)
_PREFIX = regex.compile(r"^(?:enter|select|choose|provide) (?:your )?", regex.I | regex.U)
_SENSITIVE = regex.compile(
    r"\b(?:password|api key|secret|birth date|date of birth|ethnicity|passport|work authorization)\s*[:=]",
    regex.I | regex.U,
)


def _autocomplete_key(field):
    token = (field.get("autocomplete") or "").lower().split()
    return AUTOCOMPLETE.get(token[-1]) if token else None


def _exact_key(field, label, hint):
    token_key = _autocomplete_key(field)
    label_key = ALIASES.get(label) or ALIASES.get(_PREFIX.sub("", label).strip())
    name_key = ALIASES.get(normalize_label(field.get("name"))) or ALIASES.get(normalize_label(field.get("id")))
    placeholder_key = ALIASES.get(normalize_label(field.get("placeholder")))
    current = bool(_CURRENT.search(hint))
    if token_key and label_key and token_key != label_key:
        return {"blocked": ["NEEDS_REVIEW", "Field label and autocomplete are inconsistent."], "strategy": "conflict", "keys": [label_key, token_key]}
    if (
        name_key in ("preferredLocations", "currentLocation")
        and label_key in ("currentLocation", "preferredLocations")
        and name_key != label_key
    ):
        return {"blocked": ["NEEDS_REVIEW", "Location hints conflict."], "strategy": "conflict", "keys": [label_key, name_key]}
    if label_key:
        return {"keys": [label_key], "exact": True, "strategy": "label", "current": current}
    if token_key:
        return {"keys": [token_key], "exact": True, "strategy": "autocomplete", "current": current}
    if name_key:
        return {"keys": [name_key], "exact": True, "strategy": "name", "current": current}
    if placeholder_key:
        return {"keys": [placeholder_key], "exact": True, "strategy": "placeholder", "current": current}
    return None


def classify(field, allow_populated: bool = False):
    blocked = exclusion(field, allow_populated)
    if blocked:
        return {"blocked": blocked, "strategy": "excluded"}
    label = normalize_label(field.get("groupQuestion") or field.get("label"))
    hint = " ".join(
        normalize_label(value)
        for value in (field.get("label"), field.get("groupQuestion"), field.get("name"), field.get("id"), field.get("placeholder"))
        if value
    )
    if _REFERENCES.search(hint + " " + normalize_label(field.get("section"))):
        return {"blocked": ["NEEDS_REVIEW", "This section may refer to someone other than the profile owner."], "strategy": "excluded"}
    instruction = bool(_INSTRUCTION.search(label))
    if instruction and not field.get("choice") and field.get("type") in ("text", "textarea", "contenteditable"):
        match = _TARGET.search(label)
        target = match.group(1) if match else None
        if _PROJECT_WORD.search(label):
            return {"keys": ["project"], "generated": "project", "target": target, "strategy": "generated"}
        if target or _TECHNICAL.search(label):
            return {"keys": ["skill"], "generated": "skill", "target": target, "strategy": "generated"}
        if _PROFESSIONAL.search(label):
            return {"keys": ["professionalSummary", "currentRole"], "generated": "professional", "strategy": "generated"}
        return {"blocked": ["NOT_AVAILABLE", "Professional question could not be scoped safely."], "strategy": "excluded"}
    if _APPLY_TARGET.search(hint):
        return {"blocked": ["NEEDS_REVIEW", "Application target is not a saved profile fact."], "strategy": "excluded"}
    exact = _exact_key(field, label, hint)
    if exact:
        section = normalize_label(field.get("section"))
        key = (exact.get("keys") or [None])[0]
        current = bool(_CURRENT.search(hint))
        if key == "currentLocation":
            if _WORK_SECTION.search(section):
                return {"keys": ["workLocation"], "exact": True, "strategy": "context", "current": False}
            if _EDU_SECTION.search(section):
                return {"keys": ["educationLocation"], "exact": True, "strategy": "context", "current": False}
        if key == "workLocation" and _APP_SECTION.search(section):
            return {"keys": ["preferredLocations"], "exact": True, "strategy": "context", "current": False}
        if key in ("fullName", "jobTitle"):
            if _PROJECT_SECTION.search(section):
                return {"keys": ["project"], "exact": True, "strategy": "context", "current": False}
            if _CERT_SECTION.search(section):
                return {"keys": ["certificate"], "exact": True, "strategy": "context", "current": False}
            if _SKILL_SECTION.search(section):
                return {"keys": ["skill"], "exact": True, "strategy": "context", "current": False}
            if key == "fullName" and _EDU_SECTION.search(section):
                return {"keys": ["institution"], "exact": True, "strategy": "context", "current": False}
        return exact
    social = field.get("type") == "url" and _SOCIAL.match(label)
    if social:
        return {"keys": ["socialLink"], "exact": True, "socialLabel": social.group(1), "strategy": "social", "current": bool(_CURRENT.search(hint))}
    matches = []
    for pattern, key in WEAK:
        if pattern.search(hint) and key not in matches:
            matches.append(key)
    if len(matches) == 1:
        return {"keys": matches, "strategy": "weak", "current": bool(_CURRENT.search(hint))}
    return {
        "blocked": (
            ["NEEDS_REVIEW", "Field could refer to more than one profile category."]
            if matches
            else ["NOT_AVAILABLE", "No permitted profile source matches this field."]
        ),
        "strategy": "unknown",
    }


def collect(model, records, key, current):
    column = COLUMN_NAMES.get(key, key)
    if model == "WorkExperience":
        rows = (
            [row for row in records if row.get("isCurrent") is True]
            if current or key == "currentRole"
            else records
        )
    else:
        rows = records
    values = []
    for row in rows:
        value = row.get(column)
        if isinstance(value, list):
            values.extend(value)
        else:
            values.append(value)
    return values


def build_context(fields, allow_populated=lambda field: False):
    planned = []
    for field in fields:
        planned.append({"field": field, **classify(field, allow_populated(field))})
    wanted = set()
    for item in planned:
        wanted.update(item.get("keys") or [])

    profile = repository.get_owner()
    if not profile:
        fail(404, "Profile not found.")

    related = {}
    for model, keys in GROUPS.items():
        if any(key in wanted for key in keys):
            related[model] = repository.list_owned(model, profile["publicId"])[:13]

    preferences = None
    if any(key in wanted for key in PREFERENCE_KEYS):
        preferences = get_state().collection("JobPreferences").find_one(
            {"profileId": profile["_id"]}
        )

    result = []
    for item in planned:
        if item.get("blocked"):
            result.append({**item, "facts": []})
            continue
        values = []
        for key in item.get("keys") or []:
            sources = []
            if key in DIRECT_PROFILE:
                sources.append(profile.get(key))
            if key in ADDRESS_KEYS:
                sources.append((profile.get("address") or {}).get(key))
            if key in PROJECT_COLUMNS:
                for project in profile.get("projects") or []:
                    sources.append(project.get(PROJECT_COLUMNS[key]))
            if key == "socialLink":
                for link in profile.get("otherLinks") or []:
                    if words(link.get("label")) == item.get("socialLabel"):
                        sources.append(link.get("url"))
            if key in PREFERENCE_KEYS and preferences is not None:
                raw = preferences.get(key)
                if key == "preferredLocations":
                    sources.extend(
                        row.get("location")
                        for row in (raw or [])
                        if isinstance(row, dict)
                    )
                else:
                    sources.append(raw)
            for model, rows in related.items():
                if key in GROUPS[model]:
                    sources.extend(collect(model, rows, key, item.get("current")))
            for value in sources:
                if isinstance(value, bool):
                    value = "Yes" if value else "No"
                values.append({"key": key, "value": value})

        seen = set()
        facts = []
        for fact in values:
            key = fact["key"]
            value = fact["value"]
            valid_text = isinstance(value, str) and bool(value.strip()) and len(value) <= 1000
            valid_number = isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
            if not valid_text and not valid_number:
                continue
            if key in ("professionalSummary", "educationSummary", "skillSummary", "projectDescription") and isinstance(value, str) and _SENSITIVE.search(value):
                continue
            if item.get("target") and normalize(value) != normalize(item["target"]):
                continue
            token = json.dumps([key, normalize(value)])
            if token in seen:
                continue
            seen.add(token)
            facts.append({"ref": "r" + str(len(facts) + 1), "key": key, "value": value})
        overflow = len(facts) > 12 or any(
            len(rows) > 12
            and any(key in GROUPS[model] for key in (item.get("keys") or []))
            for model, rows in related.items()
        )
        result.append({**item, "facts": facts[:12], "overflow": overflow})
    return result
