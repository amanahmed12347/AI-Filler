export const field = (name, label, type = 'text', extra) => ({
  name, label, type, maxLength: { text: 200, email: 254, tel: 40, url: 2048, textarea: 4000 }[type], ...extra,
});
const required = { required: true };
const nonnegative = { min: 0 };
const period = [
  field('startDate', 'Start date', 'period'), field('endDate', 'End date', 'period'),
  field('isCurrent', 'Current', 'check'),
];

export const personal = [
  field('fullName', 'Full name', 'text', required), field('firstName', 'First name'),
  field('middleName', 'Middle name'), field('lastName', 'Last name'),
  field('email', 'Email address', 'email'), field('phone', 'Phone number', 'tel'),
  field('currentLocation', 'Current location'), field('dateOfBirth', 'Date of birth (optional)', 'date'),
];
export const address = [
  field('line1', 'Address line 1'), field('line2', 'Address line 2'), field('city', 'City'),
  field('region', 'State or region'), field('postalCode', 'Postal code'), field('country', 'Country'),
];
export const professional = [
  field('professionalHeadline', 'Professional headline'), field('currentRole', 'Current role'),
  field('yearsOfExperience', 'Years of experience', 'number', nonnegative), field('employmentStatus', 'Employment status'),
  field('professionalSummary', 'Professional summary', 'textarea', { wide: true }),
  field('educationSummary', 'Education summary', 'textarea'), field('skillSummary', 'Skill summary', 'textarea'),
  field('githubUrl', 'GitHub URL', 'url'), field('linkedinUrl', 'LinkedIn URL', 'url'), field('portfolioUrl', 'Portfolio URL', 'url'),
];

export const records = {
  education: ['Education', 'institution', [
    field('institution', 'Institution', 'text', required), field('qualificationLevel', 'Qualification level'),
    field('degree', 'Degree'), field('specialization', 'Specialization'), field('board', 'Board'),
    field('location', 'Location'), ...period, field('graduationYear', 'Graduation year', 'number', { min: 1000, max: 9999 }),
    field('grade', 'Grade'), field('coursework', 'Coursework (one per line)', 'list', { wide: true }),
  ]],
  experience: ['Work experience', 'jobTitle', [
    field('jobTitle', 'Job title', 'text', required), field('company', 'Company', 'text', required),
    field('employmentType', 'Employment type'), field('location', 'Location'), ...period,
    field('responsibilities', 'Responsibilities (one per line)', 'list'), field('achievements', 'Achievements (one per line)', 'list'),
    field('technologies', 'Technologies (one per line)', 'list'),
  ]],
  skills: ['Skills', 'name', [
    field('name', 'Skill name', 'text', required), field('category', 'Category'), field('proficiency', 'Proficiency'),
    field('yearsOfExperience', 'Years of experience', 'number', nonnegative),
  ]],
  projects: ['Projects', 'name', [
    field('name', 'Project name', 'text', required), field('technologies', 'Technologies (one per line)', 'list'),
    field('description', 'Description', 'textarea', { wide: true }), field('githubUrl', 'GitHub URL', 'url'), field('liveUrl', 'Live URL', 'url'),
  ]],
  certifications: ['Certifications', 'name', [
    field('name', 'Certification name', 'text', required), field('issuer', 'Issuer', 'text', required),
    field('issueDate', 'Issue date', 'date'), field('expiryDate', 'Expiry date', 'date'),
    field('credentialId', 'Credential ID'), field('credentialUrl', 'Credential URL', 'url'),
  ]],
};

export function payload(spec, draft) {
  return Object.fromEntries(spec.map(({ name, type }) => {
    const value = draft[name];
    if (type === 'list') return [name, Array.isArray(value) ? value : (value ?? '').split('\n').map(row => row.trim()).filter(Boolean)];
    if (type === 'number') return [name, value === '' || value == null ? null : Number(value)];
    if (type === 'bool') return [name, value ?? null];
    if (type === 'check') return [name, Boolean(value)];
    if (name === 'endDate' && draft.isCurrent) return [name, ''];
    return [name, (value ?? '').trim()];
  }));
}
