export const profileFixture = {
  firstName: 'Zoë',
  lastName: 'Example',
  email: 'zoe@example.test',
  phone: '00123456789',
  address: { postalCode: '00072', city: 'Example City' },
  dateOfBirth: '2000-02-29',
  yearsOfExperience: 0,
  educationSummary: '',
  projects: [
    { name: 'Étude', technologies: ['JavaScript'], githubUrl: 'https://example.test/etude' },
    { name: 'Atlas', description: 'A fictional project' },
  ],
  photo: { storageKey: 'synthetic-photo.png', contentType: 'image/png', size: 42 },
};

export const relatedFixtures = {
  Education: [
    { institution: 'Example College', startDate: '2020-09', endDate: '2023-05-10', graduationYear: 2023 },
    { institution: 'Fictional Institute', isCurrent: true, coursework: ['Écriture'] },
  ],
  WorkExperience: [
    { company: 'Example Works', jobTitle: 'Intern', startDate: '2023-06', endDate: '2023-09' },
    { company: 'Imaginary Labs', jobTitle: 'Developer', isCurrent: true, technologies: ['Node.js'] },
  ],
  Skill: [
    { name: 'CaféScript', category: 'Fictional', yearsOfExperience: 0 },
    { name: '  CAFE\u0301SCRIPT  ', proficiency: 'Learning' },
  ],
  Certification: [
    { name: 'Certificate A', issuer: 'Example Guild', issueDate: '2024-02-29', credentialId: '0012' },
    { name: 'Certificate B', issuer: 'Example Guild', expiryDate: null },
  ],
  JobPreferences: [{
    desiredJobTitles: ['Developer'],
    workModes: ['remote'],
    salary: { min: 0, max: 100, currency: 'USD' },
    preferredLocations: [{ location: 'North', priority: 3 }, { location: 'South', priority: 1 }],
    noticePeriodDays: 0,
    willingToRelocate: false,
    willingToTravel: null,
  }],
  Resume: [
    {
      originalFilename: 'example.pdf', contentType: 'application/pdf', storageKey: 'file-a.pdf',
      sizeBytes: 10 * 1024 * 1024, isPrimary: true, uploadedAt: new Date('2025-01-01T00:00:00Z'),
    },
    {
      originalFilename: 'example.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      storageKey: 'file-b.docx', sizeBytes: 100, uploadedAt: new Date('2025-01-01T00:00:00Z'),
    },
  ],
};
