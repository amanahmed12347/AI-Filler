# AI Filler

AI Filler is a local MERN workspace and Chrome extension for job applications. Save your profile, education, experience, skills, projects and preferences in the workspace. The extension uses those saved details to fill supported fields on a page you authorize.

## Project at a glance

- **Purpose:** Fill supported job application fields from a saved profile while keeping the user in control of review and submission.
- **Public implementation:** React, Django REST Framework, MongoDB, and a Chrome extension. The extension checks that a filled value stayed in the form and reports which fields were verified.
- **Try it:** View the [demo screenshots](#screenshots), follow the [local setup](#run-locally), or run the [test and build checks](#verify).

## Screenshots

These images come from local test runs with fictional profiles and synthetic forms.

### Profile workspace

![AI Filler profile workspace with fictional profile and structured records](docs/screenshots/profile-workspace.png)

### Chrome extension results

![AI Filler toolbar popup showing verified fields after an authorized autofill run](docs/screenshots/extension-results.png)

### Filled application fixture

![Synthetic recruitment form with verified profile values, an existing email and a blank restricted field](docs/screenshots/filled-synthetic-form.png)

## How it works

1. Save a profile in the React workspace. Add structured records or job preferences as needed.
2. Open AI Filler from the Chrome toolbar on a supported form. Authorize the document when prompted.
3. The extension checks the local backend, detects eligible fields and processes them in visual order. For each field, it matches against MongoDB, applies a verified saved value and checks that the page retained it.
4. Review the results. Existing values, restricted questions, uploads and final submission remain under your control.

Direct autofill works locally without AI credentials. The optional Gemini and OpenRouter workflow was tested with mock providers and requires separate consent for fallback processing. Live AI is disabled in the default setup. Browser verification uses authorized synthetic fixtures. [Autofill runtime report](docs/RECRUITMENT_RUNTIME_FIX.md)

## Run locally

Install Python 3.13, Node.js 24, npm and MongoDB Community Server. From the project root, run:

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
if (!(Test-Path backend/.env)) {
  Copy-Item -LiteralPath backend/.env.example -Destination backend/.env
}
```

Start MongoDB as a single-node replica set. This example assumes `mongod` is on PATH. Run each long-lived process in a separate terminal.

```powershell
New-Item -ItemType Directory -Force .local/mongo-data | Out-Null
mongod --dbpath .local/mongo-data --bind_ip 127.0.0.1 --port 27018 --replSet aiFiller
```

```powershell
backend/.venv/Scripts/python backend/manage.py runserver 127.0.0.1:8082
```

```powershell
npm --prefix frontend run dev
```

Open the [local workspace](http://127.0.0.1:5173/). In Chrome, go to Extensions, turn on Developer mode, select **Load unpacked** and choose the `chrome-extension` folder. A saved profile is required before autofill can run.

## Verify

```powershell
backend/.venv/Scripts/python backend/manage.py check
npm --prefix frontend test
npm --prefix frontend run build
node --test chrome-extension/tests/foundation.test.mjs chrome-extension/tests/operation.test.mjs
```

The workspace browser tests require the local development services and Playwright's configured browsers. The isolated recruitment test starts its own Express instance and needs port 8082 free. [Browser test instructions](chrome-extension/README.md)

## Privacy

Keep credentials in the ignored `backend/.env` file. Use fictional data in shared screenshots and reports. Local database files, uploaded résumés, private configuration, test evidence and release archives belong outside the repository.
