# PulseCheck

Repository: [https://github.com/Mishaliii/Pulsecheck.git](https://github.com/Mishaliii/Pulsecheck.git)

## 1. Project name and description

PulseCheck is a MERN service-monitoring dashboard. It lets a user register HTTP/HTTPS endpoints, check their health on demand, and inspect recent response codes, latency, and errors.

## 2. Features and functionality

- Create, list, update, and delete endpoint monitors.
- Check all monitors at once with bounded concurrency and per-monitor operation locks.
- Filter services by status and edit monitor configuration from the dashboard.
- Configure the expected HTTP status for each endpoint.
- Run a health check on demand with a six-second request timeout.
- Classify monitors as `PENDING`, `HEALTHY`, `DEGRADED`, or `DOWN`.
- View total services, healthy percentage, and average recorded latency.
- Review the latest 20 checks for each monitor; deleting a monitor also removes its check logs.
- Validate URLs and expected status codes, and report invalid IDs, missing monitors, and database availability errors.
- Restrict checks to public IP addresses and do not follow redirects.

## 3. Technologies used

- MongoDB Atlas and Mongoose
- Node.js and Express 5
- React 19 and Vite 8
- Tailwind CSS 4 and custom responsive CSS
- Axios for browser and server HTTP requests
- Lucide React for interface icons
- dotenv for local configuration

## 4. Application architecture

The React client calls the Express API through Axios. During local development, Vite proxies `/api` to the backend. On Vercel, a shared root `api/[...path].js` function initializes a cached Mongoose connection and passes requests to Express. Express routes delegate monitor operations to controllers, which use Mongoose models to store monitors and check logs in MongoDB.

```mermaid
flowchart LR
  Browser[React + Vite dashboard] -->|Axios /api| API[Express API]
  API --> Routes[Monitor routes]
  Routes --> Controllers[Monitor controller]
  Controllers --> Models[Mongoose Monitor + CheckLog]
  Models --> DB[(MongoDB Atlas)]
  Controllers -->|HTTP health checks| Targets[Public monitored endpoints]
```

Main code areas:

- `client/src/` - dashboard and client-side API service
- `server/routes/` - monitor API routes
- `server/controllers/` - CRUD, health-check, and log handling
- `server/models/` - `Monitor` and `CheckLog` schemas
- `server/src/middleware/` - centralized Express error handling
- `server/scripts/verify-api.js` - live API verification script

## 5. Setup and installation instructions

Requirements: Node.js 20.19+ (or 22.12+) and npm. A MongoDB Atlas cluster or reachable MongoDB instance is required for the API.

Install dependencies from the project root using PowerShell:

```powershell
Set-Location .\server
npm install
Set-Location ..\client
npm install
```

Configure MongoDB Atlas:

1. Create an Atlas cluster and a database user with read/write access to the `pulsecheck` database.
2. In Atlas **Network Access**, allow the public IP address of the machine running the API.
3. Select **Connect → Drivers → Node.js** and copy the connection string.
4. Open `server/.env` and replace the `MONGODB_URI` placeholder with the Atlas URI. Use the `pulsecheck` database name and URL-encode special characters in the database user's password. Never commit the real `.env` file.

Example format (replace every angle-bracketed value):

```dotenv
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<db_username>:<url_encoded_password>@<cluster-host>/pulsecheck?retryWrites=true&w=majority&appName=pulsecheck
```

## 6. Instructions to run the application

Open two PowerShell terminals at the project root.

Terminal 1, start the API and wait for `Connected to MongoDB`:

```powershell
Set-Location .\server
npm run dev
```

Terminal 2, start Vite:

```powershell
Set-Location .\client
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). The API listens on port `5000`; its health endpoint is `http://localhost:5000/api/health`.

For Vercel, import the repository with **Root Directory set to `.` (the repository root)**, not `client/`. The root `vercel.json` builds `client/dist`, serves the SPA for non-API paths, and leaves `/api/*` to the shared serverless Express function. In Vercel **Project Settings → Environment Variables**, set:

- `MONGODB_URI` (required): the Atlas connection string; set it for every deployment environment you use.
- `CLIENT_URL` (optional): the deployed frontend origin when you need cross-origin browser access. Same-origin `/api` requests do not require it.
- `VITE_API_URL` (optional): defaults to `/api`; leave unset for the standard same-origin Vercel deployment.

Do not put credentials in `vercel.json`, source files, or `VITE_*` variables. For Atlas network access, use a supported static Vercel egress IP/range when available; allowing `0.0.0.0/0` is broad and should only be a deliberate temporary choice.

To run checks:

```powershell
Set-Location .\server
npm run check
Set-Location ..\client
npm run lint
npm run build
```

## 7. Screenshots or a short demonstration

No screenshot is included yet. Short demo flow: open the dashboard, add a monitor for a public endpoint, select **Check Now**, review the updated status and latency, open **Logs** to see its check result and timestamp, then delete the monitor and confirm it disappears from the inventory.

## 8. AI development experience with Code0

I used Code0 as a coding assistant to scaffold modules, trace API payloads across the client and server, implement validation, and create repeatable checks. I reviewed the generated code and ran the checks listed below. The live Atlas-backed API verification remains to be run with my own Atlas configuration and a public endpoint I control; the local verification script reports that prerequisite when it is missing.

## 9. Five specific tasks where I used Code0

1. **MERN project scaffold** — Code0 helped set up the Express/Mongoose server, React/Vite client, environment examples, and separated code folders. I independently ran the backend syntax check and client lint/build. **Outcome:** both applications build and have runnable development scripts.
2. **Monitor and check-log schemas** — Code0 helped define fields, defaults, timestamps, URL validation, status ranges, and network-failure status code `0`. I independently exercised trimming, defaults, invalid URL/status cases, and `CheckLog` validation. **Outcome:** invalid schema data is rejected with field-level Mongoose validation errors.
3. **Monitor API and race handling** — Code0 helped implement monitor CRUD, health checks, log history, error responses, and per-monitor operation locks. I independently tested invalid IDs, missing monitors, timeout logging, and concurrent check/delete rejection using mocked persistence. **Outcome:** these API behaviors passed local behavior checks; live database behavior still needs Atlas verification.
4. **Monitoring dashboard** — Code0 helped connect summary, create, check, delete, and history views to the actual API response shapes. I independently ran `npm run lint` and `npm run build`. **Outcome:** the responsive client compiles cleanly and exposes loading, error, and empty states.
5. **Startup diagnostics and API verifier** — Code0 helped add fail-fast MongoDB startup, connection-loss feedback, and `server/scripts/verify-api.js`. I independently tested missing/unreachable MongoDB messages, syntax checks, and the verifier's missing-target guidance. **Outcome:** setup failures are actionable and the end-to-end verification command is ready for an Atlas URI and public test endpoint.

## Repository

Push target: [Mishaliii/Pulsecheck](https://github.com/Mishaliii/Pulsecheck)