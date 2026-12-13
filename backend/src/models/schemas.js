import { Schema } from 'mongoose';
import {
  boolean, calendar, checkDateOrder, comparisonKey, instant, integer, list,
  number, profileReference, publicId, text, webUrl,
} from './fields.js';
import { serializeDocument } from './serialization.js';

const publicOptions = { transform: serializeDocument, virtuals: false };
const embeddedOptions = { strict: 'throw', _id: false, id: false, minimize: false };
const entityOptions = {
  strict: 'throw', id: false, minimize: false, optimisticConcurrency: true,
  toJSON: publicOptions, toObject: publicOptions,
};

function embedded(fields) {
  return new Schema(fields, embeddedOptions);
}

function entity(fields, options = {}) {
  const schema = new Schema({ publicId: publicId(), ...fields }, { ...entityOptions, ...options });
  schema.index({ publicId: 1 }, { unique: true });
  return schema;
}

function structured(fields) {
  const schema = entity({ profileId: profileReference(), ...fields });
  schema.index({ profileId: 1, publicId: 1 });
  return schema;
}

const requiredText = () => text({ required: true });
const longText = () => text({ maxlength: 4000 });
const period = () => ({
  startDate: calendar({ monthPrecision: true }),
  endDate: calendar({ monthPrecision: true }),
  isCurrent: boolean({ required: true, default: false }),
});

function verifyPeriod() {
  if (this.isCurrent && this.endDate) this.invalidate('endDate', 'Current records have no end date.');
  checkDateOrder(this, 'startDate', 'endDate');
}

const opaqueKey = () => text({
  required: true, select: false,
  match: /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/,
});

const address = embedded({
  line1: text(), line2: text(), city: text(), region: text(), postalCode: text(), country: text(),
});
const socialLink = embedded({ label: requiredText(), url: webUrl({ required: true }) });
const photo = embedded({
  storageKey: opaqueKey(),
  contentType: text({ required: true, enum: ['image/jpeg', 'image/png'] }),
  size: integer({ required: true, min: 1, max: 5 * 1024 * 1024 }),
  updatedAt: instant({ required: true, default: () => new Date() }),
});

export const projectSchema = new Schema({
  publicId: publicId(),
  name: requiredText(),
  description: longText(),
  technologies: list(requiredText()),
  githubUrl: webUrl(),
  liveUrl: webUrl(),
}, { ...embeddedOptions, toJSON: publicOptions, toObject: publicOptions });

const profile = entity({
  singletonKey: text({ required: true, default: 'local', enum: ['local'], immutable: true, select: false }),
  fullName: text({ required: true }),
  firstName: text(),
  middleName: text(),
  lastName: text(),
  email: text({ maxlength: 254, match: /^(?:[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+)?$/u }),
  phone: text({
    maxlength: 40,
    validate: value => value == null || value === '' ||
      (/^[+\p{Nd}\s().\-/xX#*]+$/u.test(value) && /\p{Nd}/u.test(value)),
  }),
  currentLocation: text(),
  address: address,
  dateOfBirth: calendar({ past: true }),
  professionalHeadline: text(),
  currentRole: text(),
  yearsOfExperience: number(),
  employmentStatus: text(),
  professionalSummary: longText(),
  educationSummary: longText(),
  skillSummary: longText(),
  githubUrl: webUrl(),
  linkedinUrl: webUrl(),
  portfolioUrl: webUrl(),
  otherLinks: list(socialLink),
  projects: list(projectSchema),
  photo,
  revision: integer({ required: true, default: 0 }),
}, { timestamps: true });

profile.index({ singletonKey: 1 }, { unique: true });
profile.pre('validate', function () {
  if (!this.fullName && this.firstName && this.lastName) {
    this.fullName = [this.firstName, this.middleName, this.lastName].filter(Boolean).join(' ');
  }
  const projects = this.projects;
  if (Array.isArray(projects) && new Set(projects.map(item => item?.publicId)).size !== projects.length) {
    this.invalidate('projects', 'Project IDs must be unique.');
  }
});

const education = structured({
  institution: requiredText(),
  qualificationLevel: text(),
  degree: text(),
  specialization: text(),
  board: text(),
  location: text(),
  ...period(),
  graduationYear: integer({ min: 1000, max: 9999 }),
  grade: text(),
  coursework: list(requiredText()),
});
education.pre('validate', verifyPeriod);

const workExperience = structured({
  company: requiredText(),
  jobTitle: requiredText(),
  employmentType: text(),
  location: text(),
  ...period(),
  responsibilities: list(text({ required: true, maxlength: 4000 })),
  achievements: list(text({ required: true, maxlength: 4000 })),
  technologies: list(requiredText()),
});
workExperience.pre('validate', verifyPeriod);

const skill = structured({
  name: requiredText(),
  category: text(),
  proficiency: text(),
  yearsOfExperience: number(),
});

const certification = structured({
  name: requiredText(),
  issuer: requiredText(),
  issueDate: calendar(),
  expiryDate: calendar(),
  credentialId: text(),
  credentialUrl: webUrl(),
});
certification.pre('validate', function () {
  checkDateOrder(this, 'issueDate', 'expiryDate');
});

const preferredLocation = embedded({ location: requiredText(), priority: integer({ required: true, min: 1, max: 3 }) });
const salary = embedded({
  min: number(),
  max: number(),
  currency: text({ match: /^(?:[A-Z]{3})?$/, maxlength: 3 }),
});
salary.pre('validate', function () {
  if ((this.min != null || this.max != null) && !this.currency) {
    this.invalidate('currency', 'Currency is required when an amount is provided.');
  }
  if (this.min != null && this.max != null && this.max < this.min) {
    this.invalidate('max', 'Maximum salary must be at least the minimum.');
  }
});

const ethnicityPreference = embedded({
  optIn: boolean({ required: true, default: false }),
  value: text(),
  updatedAt: instant({ default: () => new Date() }),
});
ethnicityPreference.pre('validate', function () {
  if (this.optIn === false) this.value = undefined;
});

const jobPreferences = entity({
  profileId: profileReference(),
  desiredJobTitles: list(requiredText()),
  employmentTypes: list(requiredText()),
  workModes: list(text({ required: true, enum: ['onsite', 'hybrid', 'remote'] })),
  preferredLocations: list(preferredLocation, 3),
  salary,
  noticePeriodDays: integer(),
  availabilityDate: calendar(),
  willingToRelocate: boolean(),
  willingToTravel: boolean(),
  workAuthorization: text(),
  requiresSponsorship: boolean(),
  notes: longText(),
  ethnicityPreference: { type: ethnicityPreference, select: false },
});
jobPreferences.index({ profileId: 1 }, { unique: true });
jobPreferences.pre('validate', function () {
  const locations = this.preferredLocations;
  if (!Array.isArray(locations) || locations.some(row => !row?.location || row.priority == null)) return;
  const names = new Set(locations.map(row => comparisonKey(row.location)));
  const priorities = new Set(locations.map(row => row.priority));
  if (names.size !== locations.length || priorities.size !== locations.length) {
    this.invalidate('preferredLocations', 'Locations and priorities must be unique.');
  } else if (locations.some((row, index) => index && locations[index - 1].priority > row.priority)) {
    this.preferredLocations = [...locations].sort((first, second) => first.priority - second.priority);
  }
});

const resume = entity({
  profileId: profileReference(),
  originalFilename: text({ required: true, match: /^[^\\/\x00-\x1f\x7f]+$/u }),
  storageKey: opaqueKey(),
  contentType: text({
    required: true, maxlength: 200,
    enum: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  }),
  sizeBytes: integer({ required: true, min: 1, max: 10 * 1024 * 1024 }),
  uploadedAt: instant({ required: true, default: () => new Date(), immutable: true }),
  isPrimary: boolean({ required: true, default: false }),
});
resume.index({ profileId: 1, uploadedAt: -1, publicId: -1 });
resume.index({ profileId: 1, isPrimary: 1 }, { unique: true, partialFilterExpression: { isPrimary: true } });

export const schemas = {
  UserProfile: profile,
  Education: education,
  WorkExperience: workExperience,
  Skill: skill,
  Certification: certification,
  JobPreferences: jobPreferences,
  Resume: resume,
};
