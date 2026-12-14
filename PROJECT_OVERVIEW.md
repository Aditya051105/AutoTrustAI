# AutoTrust AI — Project Overview

## 1. Basic Overview
**AutoTrust AI** is a full-stack verified used-car marketplace connecting **Buyers**, **Sellers**, and **Certified Mechanics** through standardized diagnostics, AI pricing valuation, and interactive 3D physical inspection.

### Core Workflow
1. **Seller** lists a vehicle (`Seller Garage`) and books a physical inspection.
2. **Mechanic** inspects the car (`Mechanic Studio`), enters 5-point scores, optionally uploads a `.glb`/`.gltf` 3D scan with physical damage highlights, and triggers the AI valuation engine (Trust Score + Fair Market Value).
3. **Buyer** browses verified cars (`Showroom` / `Marketplace`), inspects the 3D damage map & AI scorecard, and submits offers (`Buyer Hub`).
4. **Role Rules**: `BUYER` and `SELLER` can switch between each other; `MECHANIC` is locked to inspection workflows.

---

## 2. Technical Overview

### Frontend Packages & Libraries (`frontend/package.json`)
| Package | Purpose |
|---|---|
| `react`, `react-dom` (`19.2.x`) | Core UI library |
| `react-router-dom` (`7.18.x`) | Client-side routing & role-gated routes |
| `typescript` (`6.0.x`), `vite` (`8.2.x`) | Type checking and fast dev/production bundling |
| `tailwindcss`, `@tailwindcss/vite` (`4.3.x`) | Utility-first CSS styling |
| `axios` (`1.19.x`) | REST API client with JWT Bearer interceptor |
| `three`, `@types/three` (`0.187.x`) | 3D vehicle viewer (`OrbitControls`, `GLTFLoader`, `Raycaster`) |
| `framer-motion` (`13.0.x`) | UI animations and modal transitions |
| `lucide-react` (`1.31.x`) | Icon set |
| `clsx`, `tailwind-merge` | Conditional class helpers |

### Backend Packages & Libraries (`autotrust_backend/requirements.txt`)
| Package | Purpose |
|---|---|
| `Django` (`>=5.0,<6.2`) | Web framework & ORM |
| `djangorestframework` | REST API views, serializers, parsers |
| `djangorestframework-simplejwt` | JWT access & refresh authentication |
| `django-cors-headers` | Cross-origin requests from Vite/Vercel frontend |
| `pillow` | Vehicle image upload handling |
| `gunicorn`, `whitenoise` | Production WSGI server and static file serving |
| `dj-database-url`, `psycopg2-binary`, `PyMySQL` | PostgreSQL (Render), MySQL, or SQLite database support |

### Backend Database Models
| App | Model | Key Purpose |
|---|---|---|
| `users` | `User` | Custom auth user with `role` (`BUYER`, `SELLER`, `MECHANIC`, `MANAGER`, `ADMIN`) and `phone` |
| `vehicles` | `Vehicle` | Car specs, pricing, verification status, AI `trust_score`, and `fair_market_value` |
| `vehicles` | `VehicleImage` | Uploaded image files (`ImageField`) or external image URLs |
| `vehicles` | `VehicleDocument` | Supporting documents (`RC`, Insurance, etc.) |
| `inspections` | `Inspection` | 5-category scores, notes, uploaded `model_3d` (`.glb`/`.gltf`), and `damage_highlights` JSON pins |
| `transactions` | `Offer` | Buyer offers (`PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED`) linked to vehicle & buyer |

### Frontend Structure (`frontend/src/`)
- **Shell & Auth**: `App.tsx` (role-based header, sub-nav strip, sidebar, route guards), `context/AuthContext.tsx`, `api/axios.ts`
- **Reusable Components**: `components/Car3DInspector.tsx` (3D vehicle scan/chassis viewer + mechanic damage pin editor)
- **Pages**:
  - Public/Shared: `Home.tsx`, `Marketplace.tsx`, `VehicleDetail.tsx`, `Login.tsx`, `Register.tsx`
  - Buyer: `BuyerDashboard.tsx`
  - Seller: `SellerDashboard.tsx`, `AddVehicle.tsx`, `VehicleStatus.tsx`
  - Mechanic: `MechanicDashboard.tsx`
