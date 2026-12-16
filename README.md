# PulseCheck

PulseCheck is a MERN service-monitoring dashboard for registering HTTP/HTTPS endpoints, checking their health, and reviewing response time and recent check history.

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

The React client calls the Express API through Axios. During local development, Vite proxies `/api` to the backend. Express routes delegate monitor operations to controllers, which use Mongoose models to store monitors and check logs in MongoDB.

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

Install all dependencies from the project root using PowerShell:

```powershell
npm run install:all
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

From the project root, start the Express API and Vite client together:

```powershell
npm run dev
```

You can also start the same development process with:

```powershell
npm start
```

Open the local URL printed by Vite (normally `http://localhost:5173`). The API listens on port `5000`; its health endpoint is `http://localhost:5000/api/health`.

To run the server syntax check and client production build:

```powershell
npm run check
```

## 7. Screenshots or Demonstration

![Dashboard Overview](docs/dashboard.png)

![Check History Logs](docs/logs.png)

Short demo flow: open the dashboard, add a monitor for a public endpoint, select **Check Now**, review the updated status and latency, open **Logs** to see its check result and timestamp, then delete the monitor and confirm it disappears from the inventory.

## 8. AI development experience with Code0

I used Code0 as a coding assistant to scaffold modules, trace API payloads across the client and server, implement validation, and create repeatable checks. I reviewed the generated code and ran the checks listed below. The live Atlas-backed API verification remains to be run with my own Atlas configuration and a public endpoint I control; the local verification script reports that prerequisite when it is missing.

## 9. Six specific tasks where I used Code0

1. **MERN project scaffold** — **Code0 helped:** set up the Express/Mongoose server, React/Vite client, environment examples, and separated code folders. **I verified:** backend syntax, client lint, and client production build. **Outcome:** both applications have runnable development scripts and the client builds cleanly.
2. **Monitor and check-log schemas** — **Code0 helped:** define fields, defaults, timestamps, URL validation, status ranges, and network-failure status code `0`. **I verified:** trimming, defaults, invalid URL/status cases, and `CheckLog` validation. **Outcome:** invalid schema data is rejected with field-level Mongoose validation errors.
3. **Monitor API and race handling** — **Code0 helped:** implement monitor CRUD, health checks, log history, error responses, and per-monitor operation locks. **I verified:** invalid IDs, missing monitors, timeout logging, and concurrent check/delete rejection using mocked persistence. **Outcome:** API behavior passed local checks; live database behavior requires configured Atlas access.
4. **Monitoring dashboard** — **Code0 helped:** connect summary, create, check, delete, and history views to the API response shapes. **I verified:** `npm run lint` and `npm run build`. **Outcome:** the responsive client compiles cleanly and includes loading, error, and empty states.
5. **Startup diagnostics and API verifier** — **Code0 helped:** add fail-fast MongoDB startup, connection-loss feedback, and `server/scripts/verify-api.js`. **I verified:** missing/unreachable MongoDB messages, syntax checks, and the verifier's missing-target guidance. **Outcome:** startup failures are actionable and the live API verifier is ready for Atlas and a public test endpoint.
6. **Single-command startup and dashboard controls** — **Code0 helped:** add bounded `POST /api/monitors/check-all`, status filtering, modal monitor editing, and a root `concurrently` launcher for Express and Vite. **I verified:** `npm run dev`, server syntax checks, and the client production build. **Outcome:** the repository can be started from the project root with one command and requires no deployment-specific configuration.

## Repository

Push target: [Mishaliii/Pulsecheck](https://github.com/Mishaliii/Pulsecheck)