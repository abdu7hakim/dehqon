# Dehqon AI

Dehqon AI frontend and backend development setup.

## Development

Install dependencies in the project root and `backend/`, then run both servers:

```sh
npm install
cd backend
npm install
cd ..
npm run dev
```

The frontend runs on Vite and the backend API runs on port 8000. `npm run dev:frontend`
starts only the frontend when the backend is already running separately.

## Checks

```sh
npm run lint
npm run build
cd backend
npm test
npm run build
```
