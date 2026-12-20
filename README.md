# Smart Barber AI

Hybrid AI Hairstyle Recommendation, 2D Virtual Try-On, Smart Appointment Scheduling, and Dual-Mode (Cash & Stripe Test Mode) Payment System.

## Workspace Layout

- `web-app/client`: React + Vite + Tailwind CSS frontend (Customer, Barber, Admin)
- `web-app/server`: Node.js + Express + MongoDB REST API (Auth, RBAC, Deterministic Scheduler, Stripe Sandbox)
- `web-app/ai-service`: Python + FastAPI microservice (Image validation, MediaPipe/OpenCV face cues, duration estimator)
- `mobile-app`: React Native (Expo) mobile application (Phase 6)

## Phase 1 Quick Start

### 1. Express Server (`web-app/server`)
```bash
cd web-app/server
npm install
# Configure .env (MONGO_URI, JWT_SECRET, STRIPE_SECRET_KEY)
npm run seed
npm run dev
```

### 2. React Client (`web-app/client`)
```bash
cd web-app/client
npm install
npm run dev
```

### 3. Python FastAPI AI Service (`web-app/ai-service`)
```bash
cd web-app/ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Demo Accounts (Seeded)
Password for all demo accounts: `Password123!`
- **Admin**: `admin@smartbarber.ai`
- **Barber 1**: `zain@smartbarber.ai`
- **Barber 2**: `bilal@smartbarber.ai`
- **Customer**: `customer@smartbarber.ai`
