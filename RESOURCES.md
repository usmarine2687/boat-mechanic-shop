# Resources & Support Guide

## 📁 File Organization

### Root Directory
```
boat-mechanic-shop/
├── README.md              - Main project overview
├── SETUP.md              - Complete setup guide (Start here!)
├── QUICK_START.md        - Quick reference & commands
├── ARCHITECTURE.md       - System design & data flow
├── backend/              - Python backend
│   ├── main.py          - FastAPI application & routes
│   ├── models.py        - Database models
│   ├── schemas.py       - Validation schemas
│   ├── database.py      - DB configuration
│   ├── invoice_generator.py - PDF generation
│   ├── requirements.txt  - Python dependencies
│   ├── .env.example     - Environment template
│   ├── .gitignore
│   └── README.md        - Backend documentation
└── frontend/             - React/TypeScript frontend
    ├── src/
    │   ├── main.tsx     - React entry point
    │   ├── App.tsx      - Main app & routing
    │   ├── api.ts       - API client
    │   ├── index.css    - Global styles
    │   └── pages/
    │       ├── Dashboard.tsx
    │       ├── Customers.tsx
    │       ├── Boats.tsx
    │       ├── Engines.tsx
    │       ├── Parts.tsx
    │       ├── Repairs.tsx
    │       └── RepairForm.tsx (Most complex)
    ├── index.html
    ├── package.json     - Node dependencies
    ├── tsconfig.json    - TypeScript config
    ├── vite.config.ts   - Vite build config
    ├── tailwind.config.js - Tailwind config
    ├── .eslintrc.cjs    - ESLint config
    ├── postcss.config.js - PostCSS config
    ├── .gitignore
    └── README.md        - Frontend documentation
```

## 🚀 Quick Commands

### Backend
```bash
# First time setup
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with database credentials

# Running
uvicorn main:app --reload

# API Documentation
http://localhost:8000/docs
http://localhost:8000/redoc
```

### Frontend
```bash
# First time setup
cd frontend
npm install

# Running
npm run dev

# Build for production
npm run build

# Lint
npm run lint
```

### Database (PostgreSQL)
```bash
# Connect to database
psql -U boat_user -d boat_mechanic_shop

# Useful queries
SELECT * FROM customers;
SELECT * FROM repairs;
SELECT COUNT(*) FROM parts;
```

## 📖 When to Read What

| Goal | Read | Time |
|------|------|------|
| Get system running | SETUP.md | 15 min |
| Quick command reference | QUICK_START.md | 5 min |
| Understand architecture | ARCHITECTURE.md | 10 min |
| Backend development | backend/README.md | 10 min |
| Frontend development | frontend/README.md | 10 min |
| Project overview | README.md | 5 min |

## 🔗 API Endpoints Summary

### Base URL
```
http://localhost:8000/api
```

### Customers
```
POST   /customers              Create
GET    /customers              List
GET    /customers/{id}         Get one
PUT    /customers/{id}         Update
```

### Boats
```
POST   /boats                  Create
GET    /boats                  List
GET    /boats/{id}             Get one
PUT    /boats/{id}             Update
```

### Engines
```
POST   /engines                Create
GET    /engines                List
GET    /engines/{id}           Get one
PUT    /engines/{id}           Update
POST   /engine-movements       Record movement
```

### Parts
```
POST   /parts                  Create
GET    /parts                  List
GET    /parts/{id}             Get one
PUT    /parts/{id}             Update
```

### Repairs ⭐
```
POST   /repairs                Create (most complex)
GET    /repairs                List
GET    /repairs/{id}           Get one
PUT    /repairs/{id}           Update
GET    /repairs/{id}/invoice   Download PDF
```

## 🛠️ Development Tools Installed

### Backend
- fastapi==0.104.1
- uvicorn[standard]==0.24.0
- sqlalchemy==2.0.23
- psycopg2-binary==2.9.9
- pydantic==2.5.0
- reportlab==4.0.7
- python-dotenv==1.0.0

### Frontend
- react==18.2.0
- typescript==5.2.2
- tailwindcss==3.3.0
- vite==5.0.2
- axios==1.6.2
- react-router-dom==6.20.0

## 💻 System Requirements

**Minimum:**
- Python 3.9+
- Node.js 16+
- PostgreSQL 12+
- 2GB RAM
- 500MB disk space

**Recommended:**
- Python 3.11+
- Node.js 18+
- PostgreSQL 15+
- 4GB RAM
- 1GB disk space

## 🐛 Troubleshooting

### Backend Issues
```bash
# Check Python version
python --version

# Check virtual environment
where python  # Should show venv path

# Verify dependencies
pip list

# Check database connection
psql -U boat_user -d boat_mechanic_shop -c "SELECT 1"

# Check API
curl http://localhost:8000/health
```

### Frontend Issues
```bash
# Check Node version
node --version

# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install

# Check development server
curl http://localhost:5173

# Check for TypeScript errors
npx tsc --noEmit
```

### Database Issues
```bash
# Reset database (WARNING: deletes all data)
psql -U postgres -c "DROP DATABASE boat_mechanic_shop;"
psql -U postgres -c "CREATE DATABASE boat_mechanic_shop;"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE boat_mechanic_shop TO boat_user;"
```

## 📊 Database Schema Quick Reference

### Key Tables
- **customers** - Client information
- **boats** - Vessel registration
- **engines** - Marine engines
- **parts** - Parts inventory
- **repairs** - Repair jobs (main entity)
- **engine_movements** - Engine transfer history
- **inventory_movements** - Parts tracking
- **repair_parts** - Many-to-many junction

### Key Relationships
```
customers (1) ─── (M) boats
boats (1) ─── (M) repairs
customers (1) ─── (M) repairs
engines (1) ─── (M) repairs
parts (M) ─── (M) repairs (via repair_parts)
```

## 🎨 Component Map

### Frontend Components
```
App.tsx (Router, Navigation)
├── Dashboard (Stats & quick actions)
├── Customers (CRUD form & list)
├── Boats (CRUD form & list)
├── Engines (CRUD form & list)
├── Parts (CRUD form & list)
├── Repairs (Job list & invoice trigger)
└── RepairForm (Complex form - biggest file)
    ├── Customer selection → filters boats
    ├── Boat selection → loads engines
    ├── Engine selection (optional)
    ├── Part selection (multiple) → live calculation
    ├── Labor hours & rate → live calculation
    ├── Tax configuration → final total
    └── PDF download button
```

### Backend Routes
```
main.py (All routes)
├── Health checks (/health)
├── Customers (/api/customers/*)
├── Boats (/api/boats/*)
├── Engines (/api/engines/*)
├── Engine Movements (/api/engine-movements)
├── Parts (/api/parts/*)
└── Repairs (/api/repairs/*)
    └── Invoice generation (/repairs/{id}/invoice)
```

## 🔐 Security Checklist

### Development (Current)
- ✓ SQL injection prevention (SQLAlchemy ORM)
- ✓ Input validation (Pydantic)
- ✓ CORS handling possible
- ✗ No authentication (add for production)
- ✗ No HTTPS (add for production)
- ✗ No rate limiting (add for production)

### Production Ready
- Add OAuth2/JWT authentication
- Enable HTTPS/SSL
- Configure CORS properly
- Add rate limiting
- Use environment secrets
- Set up audit logging
- Regular security updates

## 📈 Scalability Considerations

### Current Limits
- Single shop location
- SQLite/PostgreSQL on local machine
- No caching
- No load balancing

### To Scale
1. Add multi-tenancy (shop_id field)
2. Use managed PostgreSQL
3. Add Redis caching
4. Deploy to cloud (AWS/GCP/Azure)
5. Use CDN for static files
6. Set up database replication
7. Add monitoring & alerts

## 🎓 Learning Path

**Day 1:** Get system running (SETUP.md)
**Day 2:** Explore UI, create sample data
**Day 3:** Review API documentation
**Day 4:** Understand database schema
**Day 5:** Modify and customize
**Week 2+:** Deploy to production

## 💬 Getting Help

1. **Check Documentation**
   - Start with QUICK_START.md
   - Review SETUP.md for installation issues
   - See ARCHITECTURE.md for design questions

2. **Check Logs**
   - Backend: Terminal output when running uvicorn
   - Frontend: Browser console (F12)
   - Database: PostgreSQL logs

3. **Use API Docs**
   - Interactive: http://localhost:8000/docs
   - ReDoc format: http://localhost:8000/redoc

4. **Test Endpoints**
   - Use curl or Postman
   - Swagger UI (easiest)
   - Frontend forms (most realistic)

5. **Database Inspection**
   - Use psql to query tables
   - Review models.py for schema
   - Check relationships in database

## 📝 Next Steps

1. ✅ Read SETUP.md and get system running
2. ✅ Create sample data through UI
3. ✅ Generate test invoices
4. ✅ Review ARCHITECTURE.md
5. ✅ Customize colors/branding
6. ✅ Add more features as needed
7. ✅ Deploy to production

## 📞 Support Resources

- **FastAPI Docs**: https://fastapi.tiangolo.com/
- **React Docs**: https://react.dev/
- **SQLAlchemy Docs**: https://docs.sqlalchemy.org/
- **PostgreSQL Docs**: https://www.postgresql.org/docs/
- **Tailwind CSS**: https://tailwindcss.com/docs
- **TypeScript**: https://www.typescriptlang.org/docs/

---

**Project Ready for Development & Deployment** 🚀
