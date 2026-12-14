# AI Filler

AI Filler is a local-first job application workspace. It stores your profile, education, work experience, skills, projects, certifications, preferences and resumes, then helps fill supported application forms from a Chrome extension while keeping every write under your review.

The public stack is **React + Django REST Framework + MongoDB + a Chrome Manifest V3 extension**.

- **Backend:** Python, Django REST Framework, PyMongo
- **Frontend:** React, Vite
- **Database:** MongoDB replica set
- **Browser integration:** Chrome extension with per-page authorization

## Screenshots

These images come from local runs with fictional profiles and synthetic forms.

### Profile workspace

![AI Filler profile workspace with a fictional profile and structured records](docs/screenshots/profile-workspace.png)

### Chrome extension results

![AI Filler toolbar popup showing verified fields after an authorized autofill run](docs/screenshots/extension-results.png)

### Filled application fixture

![Synthetic recruitment form with verified profile values, an existing email and a blank restricted field](docs/screenshots/filled-synthetic-form.png)

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Database design](#database-design)
- [API reference](#api-reference)
- [AI behavior](#ai-behavior)
- [Run locally](#run-locally)
- [Configuration](#configuration)
- [Using the app](#using-the-app)
- [Chrome extension](#chrome-extension)
- [Security and privacy](#security-and-privacy)
- [Troubleshooting](#troubleshooting)
- [Current limitations](#current-limitations)
- [Documentation](#documentation)

## Overview

AI Filler has three cooperating parts:

1. **React workspace** — create and maintain a saved profile, structured records, job preferences, a profile photo and a resume vault.
2. **Django REST API** — validates requests, stores documents in MongoDB, manages private files and optionally coordinates AI providers.
3. **Chrome extension** — detects supported fields on a page you explicitly authorize, fills verified saved values, checks that the page retained them and reports the result.

The default setup is local-only:

- No user account or cloud service is required.
- MongoDB runs on loopback.
- Uploaded files stay in a private local directory.
- AI is optional and disabled by default through the `priority` provider mode.
- The extension never submits an application on your behalf.

## Features

### Profile workspace

- Create and edit a single saved profile.
- Store contact details, address, professional headline, summary and links.
- Add education, work experience, skills and certifications as separate records.
- Embed projects and additional links in the profile.
- Upload a validated profile photo.
- Keep a private preference separate from the public profile response.

### Job preferences

- Desired job titles and employment types.
- Preferred work modes and locations with priority order.
- Salary range and currency.
- Notice period, availability date and relocation/travel preferences.
- Work authorization, sponsorship needs and free-form notes.

### Resume vault

- Upload PDF or DOCX resumes.
- Validate document structure before storage.
- Download the original file.
- Mark one resume as primary.
- Delete resumes with private-file cleanup.
- Preview extracted text locally before any model is involved.
- Generate a structured draft from the preview with explicit consent.
- Review and approve individual fields before importing them into the profile.

### Autofill

- Local exact matching against saved profile facts.
- Registry-based label and alias normalization.
- Context-aware handling of repeated labels such as company, location and job title.
- Sensitive and consequential fields excluded from automatic filling.
- Optional provider-backed analysis requiring explicit consent.
- Structured, server-verified mappings with confidence and status.
- Assistant proposals are reviewed, never applied automatically.

### Chrome extension

- Manifest V3 extension with `activeTab`, `scripting` and `storage` permissions.
- Per-document authorization before filling.
- Sequential field processing with verification after each write.
- Popup progress, results and Stop control.
- Support for native inputs, selects, radio/checkbox groups, ARIA controls, shadow roots and frames.

## Architecture

```mermaid
flowchart LR
    U[User] --> W[React workspace]
    W -->|/api proxy| B[Django REST API]
    E[Chrome extension] -->|authorized API calls| B
    B -->|PyMongo transactions| M[(MongoDB replica set)]
    B -->|validated files| F[(Private storage)]
    B -.->|optional consent| P[OpenRouter / Gemini]
    E -->|verified field writes| Pg[Application page]
```

### Request flow

1. The React app calls `/api/*`; Vite proxies those requests to Django on port `8082`.
2. Mutating browser requests must come from the configured frontend origin.
3. The extension calls the API with its extension origin for the two direct-extension endpoints: autofill analysis and assistant chat.
4. Every profile mutation runs through a MongoDB transaction and increments the profile revision.
5. Updates and deletes require the current revision in `If-Match`; responses return the new revision in `ETag`.
6. AI calls are attempted only after local matching, explicit consent and provider/model authorization.

## Tech stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| API | Python 3.13 | Runtime |
| API | Django 5.2 | Web framework and settings |
| API | Django REST Framework 3.16 | Request handling and views |
| API | PyMongo 4.20 | MongoDB driver and transactions |
| API | pypdf, python-docx | PDF and DOCX parsing |
| API | Pillow | Photo validation |
| API | requests | Provider HTTP transport |
| Data | MongoDB 8.x | Profile, structured records, preferences and resume metadata |
| UI | React 19.3 | Workspace interface |
| UI | Vite 8.4 | Development server, proxy and production build |
| Extension | Chrome Manifest V3 | Browser integration |
| AI | OpenRouter, Gemini | Optional provider-backed analysis and drafting |

## Project structure

```text
AI-Filler/
├─ backend/
│  ├─ ai_filler/
│  │  ├─ settings.py              Django settings and DRF configuration
│  │  ├─ urls.py                  Top-level API routes
│  │  ├─ asgi.py                  ASGI entry point
│  │  └─ wsgi.py                  WSGI entry point
│  ├─ core/
│  │  ├─ config.py                Environment parsing and validation
│  │  ├─ mongo.py                 MongoDB connection, collections and indexes
│  │  ├─ repository.py            Repository, DTOs and transactional writes
│  │  ├─ transactions.py          MongoDB session/transaction helpers
│  │  ├─ ids.py                   Public ID allocation
│  │  ├─ validators.py            Shared value validators
│  │  ├─ serialization.py         Public DTO projection
│  │  ├─ files.py                 Secure private file storage
│  │  ├─ storage.py               Managed photo/resume storage facades
│  │  ├─ api.py                   Request helpers and error translation
│  │  ├─ responses.py             Response envelope and ETag helpers
│  │  ├─ exceptions.py            API errors and DRF exception handler
│  │  ├─ middleware.py            Host, origin, CORS and security headers
│  │  ├─ views.py                 Health, readiness and base API view
│  │  └─ urls.py                  Health and readiness routes
│  ├─ profiles/
│  │  ├─ serializers.py           Profile, section and preference validation
│  │  ├─ views.py                 Profile, section, preference and photo views
│  │  ├─ photos.py                Photo validation and managed storage
│  │  └─ urls.py                  Profile routes
│  ├─ resumes/
│  │  ├─ format.py                PDF/DOCX structural validation
│  │  ├─ storage.py               Managed resume storage
│  │  ├─ views.py                 Vault, download and extraction views
│  │  ├─ urls.py                  Resume routes
│  │  └─ extraction/
│  │     ├─ text.py               Local text extraction and redaction
│  │     ├─ draft.py              Draft schema, grounding and approvals
│  │     └─ workflow.py           Preview, generate and apply workflow
│  ├─ autofill/
│  │  ├─ fields.py                Field metadata validation and matching
│  │  ├─ context.py               Field classification and profile context
│  │  ├─ mappings.py              Mapping schema and response verification
│  │  ├─ views.py                 Autofill health and analysis views
│  │  └─ urls.py                  Autofill routes
│  ├─ assistant/
│  │  ├─ chat.py                  Assistant prompt, validation and proposals
│  │  ├─ views.py                 Assistant health and chat views
│  │  └─ urls.py                  Assistant routes
│  ├─ ai/
│  │  ├─ config.py                Provider configuration and limits
│  │  ├─ service.py               Provider-independent service facade
│  │  ├─ transport.py             HTTP transport, deadlines and cancellation
│  │  ├─ openrouter.py            OpenRouter adapter
│  │  ├─ gemini.py                Gemini adapter
│  │  ├─ priority.py              Mock-only priority provider selection
│  │  └─ errors.py                Stable AI error codes
│  ├─ manage.py                   Django management entry point
│  ├─ requirements.txt            Python dependencies
│  └─ .env.example                Backend configuration template
├─ frontend/
│  ├─ src/
│  │  ├─ App.jsx                  Hash-routed workspace shell
│  │  ├─ Profile.jsx              Profile and structured record editors
│  │  ├─ Preferences.jsx          Job preference editor
│  │  ├─ Resumes.jsx              Resume vault
│  │  ├─ ResumeReview.jsx         Extraction preview and approval UI
│  │  ├─ Demo.jsx                 Autofill and assistant demo form
│  │  ├─ Connection.jsx           Local backend status
│  │  ├─ editors.jsx              Shared form editors
│  │  ├─ ui.jsx                   Shared UI primitives
│  │  ├─ formFields.js            Field metadata helpers
│  │  ├─ demoFields.js            Demo form field definitions
│  │  ├─ extension-fixture.jsx    Extension fixture page
│  │  ├─ api.js                   Fetch wrapper and envelope handling
│  │  ├─ data.js                  Resource-loading hook
│  │  └─ main.jsx                 React entry point
│  ├─ extension-fixtures/
│  │  └─ react.html               React-controlled extension fixture
│  ├─ index.html                  Vite HTML entry point
│  ├─ vite.config.js              Dev server and `/api` proxy
│  └─ package.json                Frontend dependencies and scripts
├─ chrome-extension/
│  ├─ manifest.json               Manifest V3 configuration
│  ├─ worker.js                   Service worker and orchestration
│  ├─ autofill-content.js         Page detection and field writes
│  ├─ advanced-controls.js        Choice groups, ARIA and shadow controls
│  ├─ popup.html                  Toolbar popup
│  ├─ popup.css                   Popup styles
│  ├─ popup.js                    Popup behavior
│  ├─ api.mjs                     Local API client
│  ├─ direct.mjs                  Direct autofill flow
│  ├─ protocol.mjs                Extension message protocol
│  ├─ ai-review.mjs               Optional AI review client
│  ├─ fixture.js                  Local fixture support
│  ├─ assets/                     Icons and bundled font
│  └─ README.md                   Extension-specific instructions
├─ docs/
│  ├─ screenshots/                README screenshots
│  └─ *.md                        Trackers, decisions, changelog and fix reports
├─ .gitignore
├─ PROJECT_STATUS.md
├─ WORK.md
└─ README.md
```

Runtime directories such as `backend/.venv`, `frontend/node_modules`, `.local/` and `.private/` are ignored and are not part of the source tree.

## Database design

MongoDB is the only persistence layer. Django does not use a SQL database or Django models.

### Collections

| Collection | Model name | Purpose |
| --- | --- | --- |
| `userprofiles` | `UserProfile` | The single owner profile, embedded projects, photo metadata and private preference |
| `educations` | `Education` | Education records owned by the profile |
| `workexperiences` | `WorkExperience` | Work experience records owned by the profile |
| `skills` | `Skill` | Skill records owned by the profile |
| `certifications` | `Certification` | Certification records owned by the profile |
| `jobpreferences` | `JobPreferences` | One job-preference document per profile |
| `resumes` | `Resume` | Resume metadata; file bytes live in private storage |
| `public_id_sequences` | — | Monotonic public ID allocation per entity type |

### Relationships

```mermaid
erDiagram
    USERPROFILES ||--o{ EDUCATIONS : owns
    USERPROFILES ||--o{ WORKEXPERIENCES : owns
    USERPROFILES ||--o{ SKILLS : owns
    USERPROFILES ||--o{ CERTIFICATIONS : owns
    USERPROFILES ||--|| JOBPREFERENCES : has
    USERPROFILES ||--o{ RESUMES : owns

    USERPROFILES {
        ObjectId _id PK
        int publicId
        string fullName
        object address
        array projects
        object photo
        object ethnicityPreference
        int revision
    }
    EDUCATIONS {
        ObjectId _id PK
        ObjectId profileId FK
        int publicId
        string institution
    }
    WORKEXPERIENCES {
        ObjectId _id PK
        ObjectId profileId FK
        int publicId
        string company
        string jobTitle
    }
    SKILLS {
        ObjectId _id PK
        ObjectId profileId FK
        int publicId
        string name
    }
    CERTIFICATIONS {
        ObjectId _id PK
        ObjectId profileId FK
        int publicId
        string name
        string issuer
    }
    JOBPREFERENCES {
        ObjectId _id PK
        ObjectId profileId FK
        int publicId
    }
    RESUMES {
        ObjectId _id PK
        ObjectId profileId FK
        int publicId
        string storageKey
        bool isPrimary
    }
```

- The API is single-owner: the first profile is the owner profile and all records are scoped to it.
- `profileId` stores the owning profile's MongoDB `_id`.
- `publicId` is the numeric ID exposed by the API as `id`.
- Projects and photo metadata are embedded in `userprofiles`.
- A preference document is unique per profile.
- Resume files are stored outside MongoDB; only `storageKey` and metadata are in the database.

### `userprofiles`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Internal primary key |
| `publicId` | integer | Unique public ID, returned as `id` |
| `singletonKey` | string | Internal guard that keeps one owner profile |
| `fullName` | string | Required display name |
| `firstName`, `middleName`, `lastName` | string | Optional name parts |
| `email` | string | Contact email |
| `phone` | string | Contact phone |
| `currentLocation` | string | Current city or location |
| `address` | object | `line1`, `line2`, `city`, `region`, `postalCode`, `country` |
| `dateOfBirth` | string | Optional personal field |
| `professionalHeadline` | string | Short professional label |
| `currentRole` | string | Current job title |
| `yearsOfExperience` | number | Total years of experience |
| `employmentStatus` | string | Current employment state |
| `professionalSummary` | string | Long-form summary |
| `educationSummary` | string | Education summary |
| `skillSummary` | string | Skill summary |
| `githubUrl`, `linkedinUrl`, `portfolioUrl` | string | Public links |
| `otherLinks` | array | Objects with `label` and `url` |
| `projects` | array | Objects with `id`, `name`, `description`, `technologies`, `githubUrl`, `liveUrl` |
| `photo` | object | `storageKey`, `contentType`, `size`, `updatedAt` |
| `ethnicityPreference` | object | Private `optIn`, `value`, `updatedAt`; never exposed in the public profile |
| `revision` | integer | Optimistic concurrency version |
| `createdAt`, `updatedAt` | datetime | Timestamps |

### `educations`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Internal primary key |
| `profileId` | ObjectId | Owner reference |
| `publicId` | integer | Unique public ID |
| `institution` | string | Required |
| `qualificationLevel` | string | Optional level |
| `degree` | string | Degree or qualification |
| `specialization` | string | Major or field |
| `board` | string | Education board |
| `location` | string | Institution location |
| `startDate` | string | Start date |
| `endDate` | string | End date |
| `graduationYear` | integer | Graduation year |
| `grade` | string | GPA, percentage or grade |
| `isCurrent` | boolean | Currently studying |
| `coursework` | array of strings | Relevant coursework |

### `workexperiences`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Internal primary key |
| `profileId` | ObjectId | Owner reference |
| `publicId` | integer | Unique public ID |
| `company` | string | Required |
| `jobTitle` | string | Required |
| `employmentType` | string | Full-time, contract, etc. |
| `location` | string | Work location |
| `startDate` | string | Start date |
| `endDate` | string | End date |
| `isCurrent` | boolean | Current role |
| `responsibilities` | array of strings | Responsibilities |
| `achievements` | array of strings | Achievements |
| `technologies` | array of strings | Technologies used |

### `skills`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Internal primary key |
| `profileId` | ObjectId | Owner reference |
| `publicId` | integer | Unique public ID |
| `name` | string | Required |
| `category` | string | Skill category |
| `proficiency` | string | Proficiency label |
| `yearsOfExperience` | number | Years using the skill |

### `certifications`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Internal primary key |
| `profileId` | ObjectId | Owner reference |
| `publicId` | integer | Unique public ID |
| `name` | string | Required |
| `issuer` | string | Required |
| `issueDate` | string | Issue date |
| `expiryDate` | string | Expiry date |
| `credentialId` | string | Credential identifier |
| `credentialUrl` | string | Verification URL |

### `jobpreferences`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Internal primary key |
| `profileId` | ObjectId | Owner reference, unique |
| `publicId` | integer | Unique public ID |
| `desiredJobTitles` | array of strings | Target roles |
| `employmentTypes` | array of strings | Preferred employment types |
| `workModes` | array of strings | Remote, hybrid, on-site |
| `preferredLocations` | array | Objects with `location` and `priority` |
| `salary` | object | `min`, `max`, `currency` |
| `noticePeriodDays` | integer | Notice period |
| `availabilityDate` | string | Earliest start date |
| `willingToRelocate` | boolean | Relocation preference |
| `willingToTravel` | boolean | Travel preference |
| `workAuthorization` | string | Authorization detail |
| `requiresSponsorship` | boolean | Sponsorship requirement |
| `notes` | string | Free-form notes |

### `resumes`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Internal primary key |
| `profileId` | ObjectId | Owner reference |
| `publicId` | integer | Unique public ID |
| `originalFilename` | string | Original upload name |
| `contentType` | string | PDF or DOCX media type |
| `sizeBytes` | integer | File size, maximum 10 MB |
| `storageKey` | string | Private storage identifier |
| `isPrimary` | boolean | One primary resume per profile |
| `uploadedAt` | datetime | Upload timestamp |
| `createdAt`, `updatedAt` | datetime | Timestamps |

### `public_id_sequences`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | string | Entity name, such as `Education` or `Resume` |
| `value` | integer | Last allocated public ID |

### Indexes

| Collection | Index | Options |
| --- | --- | --- |
| `userprofiles` | `publicId` | Unique |
| `userprofiles` | `singletonKey` | Unique |
| `educations`, `workexperiences`, `skills`, `certifications` | `publicId` | Unique |
| `educations`, `workexperiences`, `skills`, `certifications` | `profileId`, `publicId` | Compound |
| `jobpreferences` | `publicId` | Unique |
| `jobpreferences` | `profileId` | Unique |
| `resumes` | `publicId` | Unique |
| `resumes` | `profileId`, `uploadedAt` descending, `publicId` descending | Compound |
| `resumes` | `profileId`, `isPrimary` | Unique partial index where `isPrimary` is `true` |

### Write and revision model

- All multi-document writes run inside a MongoDB transaction.
- A profile write increments `revision` exactly once.
- Updates and deletes require `If-Match: "<revision>"`.
- Successful responses return `ETag: "<new-revision>"`.
- A stale revision returns `412`.
- Validation failures return `422`; unknown or protected fields return `400`.
- Private values are removed from public DTOs: `_id`, `profileId`, `storageKey`, `singletonKey` and `ethnicityPreference`.

## API reference

Base URL: `http://127.0.0.1:8082`

### Response envelope

Every JSON response uses the same shape:

```json
{
  "success": true,
  "message": "Profile retrieved.",
  "timestamp": "2026-12-15T10:00:00.000Z",
  "data": {}
}
```

Errors use `success: false` and may include `data: null` or field-level details.

### Conventions

- JSON requests must use `Content-Type: application/json`.
- Uploads use `multipart/form-data`.
- Mutating requests from the browser must include the configured `Origin`.
- `PUT` and `DELETE` profile operations require `If-Match`.
- Successful revisioned operations return an `ETag`.
- IDs in paths are positive safe integers.

### Core

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Process health |
| `GET` | `/api/ready` | MongoDB readiness |

### Profile

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/profile` | Retrieve the owner profile |
| `GET` | `/api/profile?projection=availability` | Check whether a profile exists |
| `POST` | `/api/profile` | Create the owner profile |
| `PUT` | `/api/profile/{id}` | Update the profile |
| `DELETE` | `/api/profile/{id}` | Delete the profile and related records |
| `GET` | `/api/profile/{section}` | List education, experience, skills or certifications |
| `POST` | `/api/profile/{section}` | Create a structured record |
| `PUT` | `/api/profile/{section}/{id}` | Update a structured record |
| `DELETE` | `/api/profile/{section}/{id}` | Delete a structured record |

Valid `{section}` values: `education`, `experience`, `skills`, `certifications`.

### Preferences and photo

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/profile/job-preferences` | Read job preferences |
| `PUT` | `/api/profile/job-preferences` | Replace job preferences |
| `GET` | `/api/profile/ethnicity-preference` | Read the private preference |
| `PUT` | `/api/profile/ethnicity-preference` | Update the private preference |
| `GET` | `/api/profile/photo` | Download the profile photo |
| `POST` | `/api/profile/photo` | Upload a PNG or JPEG photo |
| `DELETE` | `/api/profile/photo` | Delete the photo |

### Resumes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/resumes` | List resumes |
| `POST` | `/api/resumes` | Upload a PDF or DOCX resume |
| `GET` | `/api/resumes/{id}/download` | Download the original file |
| `HEAD` | `/api/resumes/{id}/download` | Check download metadata |
| `PUT` | `/api/resumes/{id}/primary` | Mark a resume as primary |
| `DELETE` | `/api/resumes/{id}` | Delete a resume and its private file |
| `POST` | `/api/resumes/{id}/parse` | Preview text or generate a draft |
| `POST` | `/api/resumes/{id}/apply-extracted-data` | Import approved draft fields |

`POST /api/resumes/{id}/parse` accepts:

```json
{ "mode": "preview" }
```

or:

```json
{
  "mode": "generate",
  "previewToken": "<token>",
  "consent": true,
  "permittedText": "<optional edited subset of the preview>"
}
```

`POST /api/resumes/{id}/apply-extracted-data` requires `If-Match` and an approval selection:

```json
{
  "draftToken": "<token>",
  "approve": true,
  "autoFillEmptyBasics": false,
  "approvals": [{ "id": "education.1" }],
  "rejectedIds": []
}
```

### Autofill

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/autofill/health` | Provider configuration and readiness |
| `POST` | `/api/autofill/analyze` | Analyze field metadata and return verified mappings |

Example request:

```json
{
  "fields": [
    { "fieldId": "f1", "label": "Email", "type": "email" },
    { "fieldId": "f2", "label": "First name", "type": "text" }
  ],
  "authorization": {
    "consent": true,
    "provider": "gemini",
    "model": "gemini-model"
  }
}
```

`authorization` is only needed when local matching cannot resolve a field and provider analysis is requested.

### Assistant

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/agent/health` | Assistant provider readiness |
| `POST` | `/api/agent/chat` | Return proposals or answers for review |

Example request:

```json
{
  "message": "Set my email",
  "formContext": [
    { "fieldId": "f1", "label": "Email", "type": "email" }
  ],
  "authorization": {
    "consent": true,
    "provider": "gemini",
    "model": "gemini-model"
  }
}
```

The assistant returns proposals with `PENDING_APPROVAL`; it does not modify the saved profile.

### Status codes

| Status | Meaning |
| --- | --- |
| `200` | Request completed |
| `201` | Record created |
| `204` | CORS preflight completed |
| `400` | Invalid request shape, ID or field |
| `403` | Disallowed origin, missing consent or forbidden projection |
| `404` | Profile, record, resume or file not found |
| `405` | Method not allowed |
| `409` | Duplicate, busy workflow or changed provider |
| `412` | Stale profile revision |
| `413` | Upload too large |
| `415` | Unsupported media type |
| `422` | Validation failure |
| `428` | Missing `If-Match` |
| `429` | Workflow or provider limit reached |
| `500` | Unexpected server error |
| `502` | Invalid or unusable provider response |
| `503` | AI configuration or provider unavailable |
| `504` | Provider timeout |

## AI behavior

AI is an optional layer over local matching.

### Local first

- Field classification and saved-value matching happen before any provider call.
- Exact saved facts are returned without external processing.
- Sensitive fields such as passwords, payment data, government identifiers, demographics, legal declarations and upload controls are excluded.
- Existing field values are preserved unless the request explicitly targets them.

### Consent and provider selection

- Provider processing requires `authorization.consent === true`.
- The requested provider and model must match the configured readiness result.
- The default `AI_PROVIDER=priority` mode is **mock-only** and makes no live requests.
- Direct provider mode requires `AI_PROVIDER=openrouter` or `AI_PROVIDER=gemini` plus a valid key and model.
- Provider responses are parsed as structured JSON, checked against a schema and verified against permitted profile facts.
- Invalid or ungrounded output is rejected rather than applied.

### Resume extraction

1. **Preview** — extracts and normalizes text locally, redacts labeled sensitive lines and returns a one-use preview token.
2. **Generate** — requires consent, a valid preview token and an unchanged profile revision; sends only the permitted text to the configured provider.
3. **Review** — returns extracted fields with evidence and duplicate states.
4. **Apply** — requires an explicit approval list, `If-Match` and a valid draft token; writes run transactionally.

### Assistant

- Treats form fields, history and job descriptions as untrusted data.
- Proposes changes only from verified saved facts.
- Blocks submission, navigation, upload, code execution and saved-profile edits.
- Returns a proposal list for the user to review.

## Run locally

### Prerequisites

- Windows PowerShell (commands below use PowerShell paths)
- Python 3.13
- Node.js 24 and npm
- MongoDB Community Server 8.x with `mongod` and `mongosh` on `PATH`
- Google Chrome

### 1. Clone the repository

```powershell
git clone https://github.com/amanahmed12347/AI-Filler.git
cd AI-Filler
```

### 2. Install backend dependencies

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install --upgrade pip
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

### 3. Install frontend dependencies

```powershell
npm --prefix frontend ci
```

### 4. Create the environment file

```powershell
if (!(Test-Path backend\.env)) {
  Copy-Item -LiteralPath backend\.env.example -Destination backend\.env
}
```

The default file is suitable for local development. Review [Configuration](#configuration) if you need different ports or provider settings.

### 5. Start MongoDB as a single-node replica set

In a dedicated terminal:

```powershell
New-Item -ItemType Directory -Force .local\mongo-data | Out-Null
mongod --dbpath .local\mongo-data --bind_ip 127.0.0.1 --port 27018 --replSet aiFiller
```

In another terminal, initialize the replica set once:

```powershell
mongosh "mongodb://127.0.0.1:27018/?directConnection=true" --eval "rs.initiate({_id:'aiFiller',members:[{_id:0,host:'127.0.0.1:27018'}]})"
```

Verify the node is writable primary:

```powershell
mongosh "mongodb://127.0.0.1:27018/?directConnection=true" --eval "db.hello().isWritablePrimary"
```

### 6. Start the Django API

```powershell
backend\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8082
```

The server creates the required MongoDB collections and indexes on first database access.

### 7. Start the React workspace

In another terminal:

```powershell
npm --prefix frontend run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

### 8. Check the API

```powershell
Invoke-RestMethod http://127.0.0.1:8082/api/health
Invoke-RestMethod http://127.0.0.1:8082/api/ready
```

`/api/ready` returns `200` only when MongoDB is a writable replica-set primary.

### 9. Load the Chrome extension

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose the `chrome-extension` folder.
5. Pin the AI Filler extension if desired.

A saved profile is required before autofill can match any fields.

### Unix notes

On macOS or Linux, use `python3`, create the virtual environment with `python3 -m venv backend/.venv`, and invoke it as `backend/.venv/bin/python`. Start MongoDB with the same flags and use your shell's path separators.

## Configuration

Backend configuration is read from `backend/.env` and the process environment.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | API bind address; loopback or `0.0.0.0` |
| `PORT` | `8082` | API port; must match the Vite proxy and extension policy |
| `DJANGO_ENV` | `development` | `development`, `test` or `production` |
| `DJANGO_SECRET_KEY` | local development key | Django secret; set a unique value outside local use |
| `DJANGO_ALLOWED_HOSTS` | `HOST` | Comma-separated allowed host names |
| `MONGODB_URI` | `mongodb://127.0.0.1:27018/ai_filler_dev?replicaSet=aiFiller` | MongoDB database and replica set |
| `MONGODB_ALLOW_ATLAS` | `false` | Allows the dedicated Atlas database pattern |
| `MONGODB_ALLOW_REMOTE` | unset | Allows a non-Atlas remote MongoDB URI |
| `FRONTEND_ORIGIN` | `http://127.0.0.1:5173` | Allowed browser origin for mutations and CORS |
| `EXTENSION_ORIGIN` | bundled extension origin | Allowed origin for direct extension requests |
| `PRIVATE_STORAGE_DIR` | `../.private` | Private photo and resume storage root |
| `AI_PROVIDER` | `priority` | `priority`, `openrouter` or `gemini` |
| `OPENROUTER_API_KEY` | empty | OpenRouter key |
| `OPENROUTER_MODEL` | empty | OpenRouter model identifier |
| `OPENROUTER_ENDPOINT` | `https://openrouter.ai/api/v1/chat/completions` | Fixed OpenRouter endpoint |
| `OPENROUTER_JSON_FALLBACK` | `false` | Optional OpenRouter JSON fallback |
| `GEMINI_API_KEY` | empty | Gemini key |
| `GEMINI_MODEL` | empty | Gemini model identifier |
| `AI_TIMEOUT_MS` | `30000` | Provider deadline, 1–120000 ms |
| `AI_MAX_OUTPUT_TOKENS` | `4096` | Output token limit |
| `AI_MAX_RESPONSE_BYTES` | `1048576` | Provider response size limit |
| `AI_TEMPERATURE` | empty | Optional sampling temperature |
| `AI_STRUCTURED_OUTPUT` | `json` | `json` or `text` |

Keep real credentials in the ignored `backend/.env` file. Never commit keys.

## Using the app

### 1. Create a profile

Open the workspace and fill in the required name plus any contact, summary and link details you want to save.

### 2. Add structured records

Use the profile sections to add education, work experience, skills and certifications. Projects are edited as part of the profile.

### 3. Set job preferences

Choose desired titles, work modes, locations, salary range, notice period and availability. These values are used by autofill when a saved field maps to a preference.

### 4. Upload a resume

Open **Resume vault** and upload a PDF or DOCX. The first resume becomes primary automatically.

### 5. Review extracted resume data

Select **Review** on a resume:

1. Generate a local preview.
2. If AI is configured, approve provider processing and generate a draft.
3. Inspect each proposed field and its evidence.
4. Approve the fields you want to import.
5. Apply the selection with the current profile revision.

### 6. Run autofill

1. Open an application page or a local demo page.
2. Open the extension popup.
3. Authorize the page.
4. Review the detected fields and results.
5. Use **Stop** if needed; existing page values are preserved.

### 7. Use the assistant

Open the demo form, enter an instruction and authorize provider processing if prompted. The assistant returns proposals and answers for review only.

## Chrome extension

### Permissions

| Permission | Reason |
| --- | --- |
| `activeTab` | Access the page the user explicitly invokes the extension on |
| `scripting` | Inject the autofill content script |
| `storage` | Keep tab-scoped state and authorization |
| `http://127.0.0.1/*` | Reach the local API |

The extension does not request host access to arbitrary websites and does not submit forms.

### How authorization works

- Opening the popup on a page shows whether it is eligible.
- Choosing **Authorize this page** starts the sequential queue.
- Authorization is scoped to the current tab/document.
- Reopening the popup shows the current operation or its result.
- The content script fills one field at a time and verifies the retained value.

### Supported controls

- Native text, email, telephone, number, URL, date, month and textarea inputs.
- Native selects and multi-selects.
- Radio and checkbox groups.
- ARIA comboboxes and listboxes.
- Open shadow roots and same-origin frames.
- `contenteditable` fields with accessible labels.

Restricted fields such as passwords, payment details, uploads, legal declarations and demographic questions are not filled automatically.

## Security and privacy

- **Local by default** — the API binds to loopback and MongoDB runs locally.
- **Origin enforcement** — browser mutations require the configured frontend origin.
- **Host enforcement** — the API validates the host and port.
- **Private preference isolation** — private preference data is stored in the profile document but excluded from public DTOs.
- **Private file storage** — photos and resumes are stored under `PRIVATE_STORAGE_DIR` with restricted permissions and validated keys.
- **Upload validation** — PDF, DOCX and image uploads are checked for size, structure and matching media types.
- **No-store responses** — API responses set `Cache-Control: no-store`.
- **Sensitive field filtering** — sensitive questions are blocked from automatic handling.
- **AI minimization** — only permitted fields and saved facts are sent, with URLs, emails and phone numbers redacted in prompts.
- **Consent gates** — resume processing, autofill analysis and assistant chat require explicit authorization.
- **No automatic submission** — final review and submission remain with the user.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `/api/ready` returns `503` | MongoDB is not running or is not a replica-set primary | Start `mongod` with `--replSet aiFiller` and run `rs.initiate(...)` |
| `Request host is not allowed` | The API port in the URL does not match `PORT` | Use `http://127.0.0.1:8082` or update `PORT` consistently |
| `Request origin is not allowed` | The frontend origin differs from `FRONTEND_ORIGIN` | Match the Vite origin exactly |
| `If-Match is required` | An update or delete omitted the revision header | Reload the record and send its `ETag` as `If-Match` |
| `Profile revision is stale` | Another write changed the profile | Reload before retrying |
| Vite returns API errors | The proxy target port is wrong | Set `PORT` before starting Vite or use the default `8082` |
| Extension cannot reach the API | The extension origin is not `EXTENSION_ORIGIN` | Load the bundled extension or set the matching origin |
| AI health shows `missing` | No provider key or model is configured | Keep mock mode or configure a provider |
| Upload rejected | The file is invalid, too large or has a mismatched type | Use a valid PDF/DOCX under 10 MB, or PNG/JPEG under 5 MB |
| `pip` or `python` not found | Python is not on `PATH` | Install Python 3.13 and reopen the terminal |
| `npm ci` fails | Node version mismatch | Use Node.js 24.x |

## Current limitations

- The workspace is single-user and single-profile; there is no authentication or multi-tenant isolation.
- Live AI calls are disabled by default through the mock-only `priority` provider.
- Atlas support is opt-in and not verified in this local setup.
- The extension targets supported form controls; unusual custom widgets may require review.
- No Docker, Kubernetes or other container configuration is included.
- Some documents under `docs/` describe the earlier Node/Express implementation and are retained as historical records.

## Documentation

- [Chrome extension guide](chrome-extension/README.md)
- [Project tracker](docs/PROJECT_TRACKER.md)
- [Decisions](docs/DECISIONS.md)
- [Changelog](docs/CHANGELOG.md)
- [Test status](docs/TEST_STATUS.md)
- [Historical phase reports](docs/)
- [Project status](PROJECT_STATUS.md)
- [Work record](WORK.md)
