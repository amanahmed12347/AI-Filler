# Environment verification

Verified December 10, 2026 on Windows x64. PowerShell 7.7.0, Node 24.24.0, Git 2.56.0.windows.4, npm 11.6.4, MongoDB Community 8.0.26 and Microsoft Edge 158.0.4370.61. npm, mongod and mongosh were absent from PATH initially. Reused Node, Git and Edge. No Windows service or system settings were changed.

Portable npm was fetched from the npm registry and extracted locally with these steps.

```powershell
New-Item -ItemType Directory -Force .local/npm | Out-Null
Invoke-WebRequest https://registry.npmjs.org/npm/-/npm-11.6.4.tgz -OutFile .local/npm.tgz
tar -xzf .local/npm.tgz -C .local/npm
node .local/npm/package/bin/npm-cli.js --version
```

The [MongoDB setup](04-mongodb-setup.md) records the project-local executable and run commands. Ports 5173, 8082 and 27018 were available at the first check and listened exclusively on 127.0.0.1 during verification.
