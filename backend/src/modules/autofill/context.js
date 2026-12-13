import { exclusion, normalize, words } from './fields.js';
import { fail } from '../profile/routes.js';

// Canonical keys mirror the persisted models. Aliases are normalized with the
// same function as webpage metadata before lookup, so ordering and punctuation
// never decide whether a saved value can be used.
const registry = {
  fullName: ['full name', 'fullname', 'applicant name', 'candidate name', 'applicant full name',
    'your name', 'your full name', 'name'],
  firstName: ['first name', 'firstname', 'given name', 'givenname', 'forename', 'fname', 'first'],
  middleName: ['middle name', 'middlename', 'middle initial', 'additional name', 'mname'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'familyname', 'lname', 'last'],
  email: ['email', 'email address', 'emailaddress', 'e mail', 'e mail address', 'contact email',
    'email id', 'e mail id', 'primary email', 'work email', 'personal email'],
  phone: ['phone', 'phone number', 'phonenumber', 'telephone', 'telephone number', 'mobile',
    'mobile number', 'mobilenumber', 'contact number', 'contact phone', 'cell phone', 'cellphone',
    'cell', 'phone no', 'tel'],
  currentLocation: ['current location', 'currentlocation', 'current city', 'current city of residence', 'current location city', 'currentcity',
    'city of residence', 'residential city', 'present location', 'current residence',
    'where do you currently live', 'location'],
  city: ['city', 'town', 'city name'],
  region: ['state', 'province', 'region', 'state province'],
  country: ['country', 'country of residence'],
  postalCode: ['zip', 'zip code', 'postal code', 'postcode'],
  line1: ['address', 'street address', 'address line 1', 'addressline1', 'mailing address',
    'home address', 'street'],
  line2: ['address line 2', 'addressline2', 'apartment', 'apartment suite', 'suite', 'unit'],
  professionalHeadline: ['professional headline', 'headline', 'professional tagline', 'tagline',
    'professional title'],
  currentRole: ['current role', 'current job title', 'current position', 'present role',
    'present job title', 'current designation', 'current job role', 'present designation'],
  jobTitle: ['job title', 'jobtitle', 'position title', 'role', 'designation', 'title'],
  company: ['company', 'company name', 'employer', 'employer name', 'current employer',
    'current company', 'present company', 'present employer', 'present organization',
    'organization', 'organisation', 'workplace'],
  yearsOfExperience: ['years of experience', 'year of experience', 'total experience',
    'experience years', 'years experience', 'total years of experience', 'work experience years'],
  employmentStatus: ['employment status', 'current employment status', 'employment state'],
  professionalSummary: ['professional summary', 'profile summary', 'career summary',
    'personal summary', 'professional bio', 'bio', 'about you', 'about me', 'summary'],
  educationSummary: ['education summary'],
  skillSummary: ['skill summary', 'skills summary', 'skills overview'],
  skillCategory: ['skill category', 'skill categories'],
  proficiency: ['proficiency', 'skill level', 'proficiency level'],
  githubUrl: ['github', 'github url', 'github profile', 'github link', 'github profile url',
    'git hub', 'git hub url', 'git hub profile', 'git hub link', 'git hub profile url'],
  linkedinUrl: ['linkedin', 'linkedin url', 'linkedin profile', 'linkedin link',
    'linkedin profile url', 'linked in', 'linked in url', 'linked in profile',
    'linked in link', 'linked in profile url'],
  portfolioUrl: ['portfolio', 'portfolio url', 'portfolio link', 'portfolio website',
    'personal website', 'personal site', 'website', 'website url', 'other website',
    'other website url', 'web portfolio', 'work samples'],
  institution: ['institution', 'institution name', 'school', 'school name', 'university',
    'university name', 'college', 'college name', 'institute', 'institute name',
    'educational institution', 'alma mater'],
  degree: ['degree', 'degree name', 'educational qualification', 'qualification',
    'qualification name'],
  qualificationLevel: ['education level', 'qualification level', 'highest qualification',
    'highest education', 'education qualification'],
  specialization: ['major', 'specialization', 'specialisation', 'field of study', 'stream',
    'subject', 'concentration'],
  graduationYear: ['graduation year', 'year of graduation', 'passing year', 'year passed',
    'completion year'],
  grade: ['grade', 'gpa', 'cgpa', 'percentage', 'marks', 'score', 'academic score'],
  board: ['education board', 'examination board', 'board of education', 'board'],
  educationLocation: ['school location', 'university location', 'college location',
    'institution location', 'education location'],
  educationStart: ['education start date', 'degree start date', 'school start date',
    'college start date'],
  educationEnd: ['education end date', 'degree end date', 'school end date', 'college end date'],
  workStart: ['employment start date', 'job start date', 'work start date', 'company start date'],
  workEnd: ['employment end date', 'job end date', 'work end date', 'company end date'],
  workLocation: ['employer location', 'job location', 'work location', 'office location',
    'company location'],
  responsibilities: ['responsibilities', 'job responsibilities', 'key responsibilities', 'duties',
    'work duties', 'role responsibilities'],
  achievements: ['achievements', 'key achievements', 'accomplishments', 'work achievements'],
  workTechnologies: ['work technologies', 'employment technologies', 'technologies used at work'],
  coursework: ['coursework', 'relevant coursework', 'courses', 'coursework topics'],
  employmentType: ['current employment type', 'employment type', 'job type', 'work type'],
  skill: ['skill', 'skills', 'technical skill', 'technical skills', 'key skill', 'key skills',
    'professional skill', 'professional skills', 'core competency', 'core competencies',
    'competency', 'competencies', 'programming language', 'programming languages',
    'technologies', 'technology', 'tech stack', 'areas of expertise', 'expertise'],
  project: ['project', 'project name', 'portfolio project'],
  projectUrl: ['project url', 'live project url', 'project link', 'live url'],
  projectDescription: ['project description', 'project summary'],
  projectTechnology: ['project technology', 'project technologies', 'project stack',
    'technologies used'],
  projectRepository: ['project repository', 'project github url', 'repository url', 'repo url'],
  certificate: ['certification', 'certifications', 'certification name', 'certificate',
    'certificate name'],
  issuer: ['issuer', 'certification issuer', 'certificate issuer', 'issued by'],
  issueDate: ['certification issue date', 'certificate issue date', 'issue date'],
  expiryDate: ['certification expiry date', 'certificate expiry date', 'expiry date',
    'expiration date'],
  credentialUrl: ['certification url', 'certificate url', 'credential url', 'verification url'],
  credentialId: ['certification id', 'certificate id', 'credential id', 'license number',
    'certificate number'],
  desiredJobTitles: ['desired job title', 'desired role', 'preferred role', 'preferred job title',
    'target role', 'target job title', 'job title desired'],
  employmentTypes: ['preferred employment type', 'employment preference', 'preferred job type',
    'job type preference'],
  workModes: ['preferred work mode', 'preferred work arrangement', 'work arrangement', 'work mode',
    'work style', 'remote hybrid preference'],
  preferredLocations: ['preferred location', 'preferred job location', 'preferred work location',
    'preferred city', 'preferred job city', 'preferred work city', 'preferred locations', 'preferred job locations', 'desired location', 'job location preference', 'location preference',
    'locations preferred'],
  noticePeriodDays: ['notice period days', 'notice period in days', 'notice period',
    'availability notice'],
  availabilityDate: ['availability date', 'available to start', 'available start date',
    'date available', 'earliest start date'],
  willingToRelocate: ['willing to relocate', 'are you willing to relocate', 'open to relocation',
    'relocation'],
  willingToTravel: ['willing to travel', 'are you willing to travel', 'open to travel'],
};

const requiredMarkers = /[*✱✳]/gu;
const markerWords = /\b(?:required|optional)\b/giu;
const leadingInstruction = /^(?:please\s+)?(?:enter|type|provide|add)\s+(?:your\s+)?/u;
const trailingField = /\b(?:field|input)\s*$/u;

export function normalizeLabel(value) {
  if (typeof value !== 'string') return '';
  return words(value)
    .replace(/[()[\]{}]/gu, ' ')
    .replace(requiredMarkers, ' ')
    .replace(markerWords, ' ')
    .replace(leadingInstruction, '')
    .replace(trailingField, '')
    .replace(/[^\p{L}\p{N}+#. ]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

const aliases = new Map();
for (const [key, values] of Object.entries(registry)) {
  for (const value of values) {
    const alias = normalizeLabel(value);
    if (!alias) continue;
    if (aliases.has(alias) && aliases.get(alias) !== key) {
      throw new Error('Ambiguous autofill alias: ' + alias);
    }
    aliases.set(alias, key);
  }
}

const autocomplete = {
  name: 'fullName', 'given-name': 'firstName', 'additional-name': 'middleName',
  'family-name': 'lastName', email: 'email', tel: 'phone', 'address-level2': 'city',
  'address-level1': 'region', 'postal-code': 'postalCode', 'country-name': 'country',
  'address-line1': 'line1', 'address-line2': 'line2', organization: 'company',
  'organization-title': 'jobTitle',
};
const directProfile = [
  'fullName', 'firstName', 'middleName', 'lastName', 'email', 'phone', 'currentLocation',
  'professionalHeadline', 'currentRole', 'yearsOfExperience', 'employmentStatus', 'professionalSummary',
  'educationSummary', 'skillSummary', 'githubUrl', 'linkedinUrl', 'portfolioUrl',
];
const addressKeys = ['line1', 'line2', 'city', 'region', 'postalCode', 'country'];
const preferenceKeys = ['desiredJobTitles', 'employmentTypes', 'workModes', 'preferredLocations',
  'noticePeriodDays', 'availabilityDate', 'willingToRelocate', 'willingToTravel'];
const groups = {
  Education: ['institution', 'degree', 'qualificationLevel', 'specialization', 'graduationYear', 'grade',
    'board', 'educationLocation', 'educationStart', 'educationEnd', 'coursework'],
  WorkExperience: ['company', 'jobTitle', 'currentRole', 'workStart', 'workEnd', 'workLocation', 'employmentType',
    'responsibilities', 'achievements', 'workTechnologies'],
  Skill: ['skill', 'skillCategory', 'proficiency'],
  Certification: ['certificate', 'issuer', 'issueDate', 'expiryDate', 'credentialUrl', 'credentialId'],
};
const columnNames = {
  currentRole: 'jobTitle', skill: 'name', skillCategory: 'category', certificate: 'name',
  workStart: 'startDate', workEnd: 'endDate', workTechnologies: 'technologies',
  educationStart: 'startDate', educationEnd: 'endDate', educationLocation: 'location', workLocation: 'location',
};
const projectColumns = {
  project: 'name', projectUrl: 'liveUrl', projectDescription: 'description',
  projectTechnology: 'technologies', projectRepository: 'githubUrl',
};
const weak = [
  [/\b(?:e ?mail|contact mail)\b/u, 'email'], [/\b(?:phone|telephone|mobile)\b/u, 'phone'],
  [/\blinked ?in\b/u, 'linkedinUrl'], [/\bgit ?hub\b/u, 'githubUrl'],
  [/\b(?:portfolio|personal website|other website)\b/u, 'portfolioUrl'],
  [/\b(?:university|school|college|institution)\b/u, 'institution'],
  [/\b(?:employer|company|organization|organisation)\b/u, 'company'],
  [/\bjob title\b/u, 'jobTitle'], [/\b(?:skills?|competenc\w*|programming languages?)\b/u, 'skill'],
  [/\bprojects?\b/u, 'project'], [/\bcertifications?\b/u, 'certificate'],
  [/\bwork (?:mode|arrangement)\b/u, 'workModes'],
  [/\bnotice period\b/u, 'noticePeriodDays'], [/\b(?:location|city)\b/u, 'currentLocation'],
  [/\b(?:degree|qualification)\b/u, 'degree'],
];

function exactKey(field, label, hint) {
  const token = field.autocomplete?.toLowerCase().split(/\s+/u).at(-1);
  const labelKey = aliases.get(label) ?? aliases.get(label.replace(/^(?:enter|select|choose|provide) (?:your )?/u, '').trim());
  const nameKey = aliases.get(normalizeLabel(field.name)) ?? aliases.get(normalizeLabel(field.id));
  const placeholderKey = aliases.get(normalizeLabel(field.placeholder));
  const tokenKey = autocomplete[token];
  if (tokenKey && labelKey && tokenKey !== labelKey) {
    return { blocked: ['NEEDS_REVIEW', 'Field label and autocomplete are inconsistent.'], strategy: 'conflict', keys: [labelKey, tokenKey] };
  }
  if (['preferredLocations', 'currentLocation'].includes(nameKey) &&
      ['currentLocation', 'preferredLocations'].includes(labelKey) && nameKey !== labelKey) {
    return { blocked: ['NEEDS_REVIEW', 'Location hints conflict.'], strategy: 'conflict', keys: [labelKey, nameKey] };
  }
  if (labelKey) return { keys: [labelKey], exact: true, strategy: 'label', current: /\bcurrent\b/u.test(hint) };
  if (tokenKey) return { keys: [tokenKey], exact: true, strategy: 'autocomplete', current: /\bcurrent\b/u.test(hint) };
  if (nameKey) return { keys: [nameKey], exact: true, strategy: 'name', current: /\bcurrent\b/u.test(hint) };
  if (placeholderKey) return { keys: [placeholderKey], exact: true, strategy: 'placeholder', current: /\bcurrent\b/u.test(hint) };
  return null;
}

export function classify(field, allowPopulated = false) {
  const blocked = exclusion(field, allowPopulated);
  if (blocked) return { blocked, strategy: 'excluded' };
  const label = normalizeLabel(field.groupQuestion || field.label);
  const hint = [field.label, field.groupQuestion, field.name, field.id, field.placeholder]
    .filter(Boolean).map(normalizeLabel).join(' ');
  if (/\b(?:references?|referee|emergency contact|dependents?|guardian|recruiter)\b/u.test(hint + ' ' + normalizeLabel(field.section))) {
    return { blocked: ['NEEDS_REVIEW', 'This section may refer to someone other than the profile owner.'], strategy: 'excluded' };
  }
  const instruction = /\b(?:describe|summarize|summarise|tell us|explain|list)\b/u.test(label);
  if (instruction && !field.choice && ['text', 'textarea', 'contenteditable'].includes(field.type)) {
    const target = label.match(/\b(?:experience with|experience using|skills in|skills with)\s+(.+?)[?.!]*$/u)?.[1];
    if (/\bprojects?\b/u.test(label)) return { keys: ['project'], generated: 'project', target, strategy: 'generated' };
    if (target || /\b(?:technical|programming|skills?)\b/u.test(label)) return { keys: ['skill'], generated: 'skill', target, strategy: 'generated' };
    if (/\b(?:professional|background|experience|employment)\b/u.test(label)) {
      return { keys: ['professionalSummary', 'currentRole'], generated: 'professional', strategy: 'generated' };
    }
    return { blocked: ['NOT_AVAILABLE', 'Professional question could not be scoped safely.'], strategy: 'excluded' };
  }
  if (/\b(?:position|role|title)\s+(?:applying|sought)\b|\b(?:company|employer)\s+(?:applying|applied)\b/u.test(hint)) {
    return { blocked: ['NEEDS_REVIEW', 'Application target is not a saved profile fact.'], strategy: 'excluded' };
  }
  const exact = exactKey(field, label, hint);
  if (exact) {
    const section = normalizeLabel(field.section);
    const key = exact.keys?.[0];
    if (key === 'currentLocation') {
      if (/\b(?:work|employment|experience|employer)\b/u.test(section)) {
        return { keys: ['workLocation'], exact: true, strategy: 'context', current: false };
      }
      if (/\b(?:education|school|college|university|academic)\b/u.test(section)) {
        return { keys: ['educationLocation'], exact: true, strategy: 'context', current: false };
      }
    }
    if (key === 'workLocation' && /\b(?:application|preference|preferred|job search)\b/u.test(section)) {
      return { keys: ['preferredLocations'], exact: true, strategy: 'context', current: false };
    }
    if (['fullName', 'jobTitle'].includes(key)) {
      if (/\bprojects?\b/u.test(section)) {
        return { keys: ['project'], exact: true, strategy: 'context', current: false };
      }
      if (/\b(?:certificat\w*|licen[cs]\w*)\b/u.test(section)) {
        return { keys: ['certificate'], exact: true, strategy: 'context', current: false };
      }
      if (/\b(?:skills?|competenc)/u.test(section)) {
        return { keys: ['skill'], exact: true, strategy: 'context', current: false };
      }
      if (key === 'fullName' && /\b(?:education|school|college|university)\b/u.test(section)) {
        return { keys: ['institution'], exact: true, strategy: 'context', current: false };
      }
    }
    return exact;
  }
  const social = field.type === 'url' && label.match(/^(.+) (?:url|profile link)$/u);
  if (social) return { keys: ['socialLink'], exact: true, socialLabel: social[1], strategy: 'social', current: /\bcurrent\b/u.test(hint) };
  const matches = [...new Set(weak.filter(([regex]) => regex.test(hint)).map(([, key]) => key))];
  if (matches.length === 1) return { keys: matches, strategy: 'weak', current: /\bcurrent\b/u.test(hint) };
  return { blocked: matches.length
    ? ['NEEDS_REVIEW', 'Field could refer to more than one profile category.']
    : ['NOT_AVAILABLE', 'No permitted profile source matches this field.'], strategy: 'unknown' };
}

function collect(model, records, key, current) {
  const column = columnNames[key] ?? key;
  const values = rows => rows.flatMap(row => Array.isArray(row[column]) ? row[column] : [row[column]]);
  if (model === 'WorkExperience') {
    const rows = current || key === 'currentRole' ? records.filter(row => row.isCurrent === true) : records;
    return values(rows);
  }
  return values(records);
}

export async function buildContext(store, fields, allowPopulated = () => false) {
  const planned = fields.map(field => ({ field, ...classify(field, allowPopulated(field)) }));
  const wanted = new Set(planned.flatMap(item => item.keys ?? []));
  const select = directProfile.filter(key => wanted.has(key));
  if (addressKeys.some(key => wanted.has(key))) select.push(...addressKeys.filter(key => wanted.has(key)).map(key => 'address.' + key));
  for (const [key, column] of Object.entries(projectColumns)) if (wanted.has(key)) select.push('projects.' + column);
  if (wanted.has('socialLink')) select.push('otherLinks.label', 'otherLinks.url');
  const profile = await store.models.UserProfile.findOne().select(['_id', ...select].join(' '));
  if (!profile) fail(404, 'Profile not found.');
  const [related, preferences] = await Promise.all([
    Promise.all(Object.entries(groups).filter(([, keys]) => keys.some(key => wanted.has(key)))
      .map(async ([model, keys]) => {
        const columns = keys.filter(key => wanted.has(key)).map(key => columnNames[key] ?? key);
        if (model === 'WorkExperience') columns.push('isCurrent');
        const rows = await store.models[model].find({ profileId: profile._id }).select(columns.join(' '))
          .sort({ publicId: 1 }).limit(13).lean();
        return [model, rows];
      })),
    preferenceKeys.some(key => wanted.has(key)) ? store.models.JobPreferences.findOne({ profileId: profile._id })
      .select(preferenceKeys.filter(key => wanted.has(key)).join(' ')).lean() : null,
  ]);

  return planned.map(item => {
    if (item.blocked) return { ...item, facts: [] };
    const values = item.keys.flatMap(key => {
      let sources = [];
      if (directProfile.includes(key)) sources.push(profile[key]);
      if (addressKeys.includes(key)) sources.push(profile.address?.[key]);
      if (Object.hasOwn(projectColumns, key)) {
        sources.push(...(profile.projects ?? []).flatMap(project => project[projectColumns[key]]));
      }
      if (key === 'socialLink') {
        sources.push(...(profile.otherLinks ?? []).filter(link => words(link.label) === item.socialLabel).map(link => link.url));
      }
      if (preferenceKeys.includes(key)) {
        const raw = preferences?.[key];
        sources.push(...(key === 'preferredLocations' ? (raw ?? []).map(row => row.location) : [raw].flat()));
      }
      for (const [model, rows] of related) {
        if (groups[model].includes(key)) sources.push(...collect(model, rows, key, item.current));
      }
      return sources.map(value => ({ key, value: typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value }));
    });
    const seen = new Set();
    const facts = [];
    for (const fact of values) {
      const { value, key } = fact;
      if ((typeof value !== 'string' || !value.trim() || value.length > 1000) &&
          (typeof value !== 'number' || !Number.isFinite(value))) continue;
      if (['professionalSummary', 'educationSummary', 'skillSummary', 'projectDescription'].includes(key) && /\b(?:password|api key|secret|birth date|date of birth|ethnicity|passport|work authorization)\s*[:=]/iu.test(value)) continue;
      if (item.target && normalize(value) !== normalize(item.target)) continue;
      const token = JSON.stringify([key, normalize(value)]);
      if (seen.has(token)) continue;
      seen.add(token);
      facts.push({ ref: 'r' + (facts.length + 1), key, value });
    }
    return { ...item, facts: facts.slice(0, 12), overflow: facts.length > 12 || related.some(([model, rows]) => rows.length > 12 && item.keys.some(key => groups[model].includes(key))) };
  });
}
