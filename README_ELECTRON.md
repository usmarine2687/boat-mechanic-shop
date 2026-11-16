# Boat Mechanic Shop - Electron Desktop Application

## ✅ Build Complete!

The desktop application has been successfully built and is running!

### Current Status

- **Backend**: Running on `http://localhost:8000` with SQLite database
- **Frontend**: Electron desktop app with system tray integration
- **Windows Installer**: `dist/Boat Mechanic Shop Setup 0.0.1.exe`
- **Portable Executable**: `dist/Boat Mechanic Shop 0.0.1.exe`

### How to Run

#### Option 1: Run Portable Executable
```powershell
# Terminal 1: Start the backend server
cd C:\Users\edwar\boat-mechanic-shop\backend
.\venv\Scripts\python main.py

# This will print: "Uvicorn running on http://127.0.0.1:8000"

# Terminal 2: Run the Electron app
C:\Users\edwar\boat-mechanic-shop\frontend\dist\"Boat Mechanic Shop 0.0.1.exe"
```

The app will:
1. Show a system tray icon (bottom right)
2. Click the tray icon to show/hide the window
3. Window contains your boat mechanic shop UI
4. Press `Ctrl+Q` to quit or use File > Exit menu

#### Option 2: Install via Installer
```powershell
# Run the installer
C:\Users\edwar\boat-mechanic-shop\frontend\dist\"Boat Mechanic Shop Setup 0.0.1.exe"

# Then start the backend before running the app
cd C:\Users\edwar\boat-mechanic-shop\backend
.\venv\Scripts\python main.py
```

### Features Implemented

✅ **Desktop Application**
- Electron-based with Windows/Linux support
- System tray icon with click-to-show/hide functionality
- Keyboard shortcuts (Ctrl+Q to quit, F12 for DevTools)
- Application menu with File > Exit and View > Toggle Developer Tools

✅ **Backend**
- FastAPI REST API on port 8000
- SQLite database (`boat_mechanic_shop.db`)
- CORS enabled for Electron app
- Full CRUD operations for: Customers, Boats, Engines, Parts, Repairs

✅ **Frontend**
- React + TypeScript UI
- Multi-page navigation
- Real-time status filtering for repairs
- Invoice PDF generation
- Form management for all entities

✅ **Database**
- Auto-migrations on startup
- SQLite for easy development/deployment
- No need for PostgreSQL or other server

### Project Structure

```
boat-mechanic-shop/
├── backend/
│   ├── main.py                 # FastAPI server entry point
│   ├── database.py             # SQLAlchemy setup
│   ├── models.py               # Database models
│   ├── schemas.py              # Pydantic schemas
│   ├── invoice_generator.py    # PDF generation
│   ├── requirements.txt        # Python dependencies
│   └── venv/                   # Python virtual environment
│
└── frontend/
    ├── src/                    # React application
    ├── electron/               # Electron main process
    │   ├── main.ts            # Window, tray, IPC handling
    │   ├── preload.ts         # Security bridge
    │   └── tsconfig.json
    ├── dist/                   # Built app (executables)
    ├── dist-electron/          # Compiled Electron main
    ├── package.json            # Node dependencies & build config
    ├── vite.config.ts          # Vite build configuration
    └── tsconfig.json           # TypeScript configuration
```

### Configuration

**Backend (.env)**
```
DATABASE_URL=sqlite:///./boat_mechanic_shop.db
```

Change to PostgreSQL if needed:
```
DATABASE_URL=postgresql://user:password@localhost/boat_mechanic_shop
```

### Building from Source

```powershell
# Install dependencies (first time only)
cd C:\Users\edwar\boat-mechanic-shop\frontend
npm install
npm install -D terser

# Build the app
npm run electron-build

# Output files will be in dist/ folder
```

### Troubleshooting

**Backend won't start:**
```powershell
# Make sure Python venv is activated and dependencies are installed
cd C:\Users\edwar\boat-mechanic-shop\backend
.\venv\Scripts\pip install -r requirements.txt
```

**Port 8000 already in use:**
```powershell
# Kill existing processes
Get-Process | Where-Object { $_.ProcessName -like "*python*" } | Stop-Process -Force
```

**App window not visible:**
- Check the system tray (bottom right corner)
- Click the Boat Mechanic Shop icon to show the window
- Use Alt+Tab to switch to the window if it's behind other apps

**High number of processes:**
- The app can spawn multiple processes; close all via Ctrl+Q
- Or kill via Task Manager

### Next Steps (Optional Enhancements)

1. **Auto-start backend** - Create a Windows Service or scheduled startup
2. **Bundle backend** - Include Python interpreter in the installer
3. **Database migration** - Switch to PostgreSQL for production
4. **Custom icon** - Add application icon (replace default Electron icon)
5. **Auto-update** - Implement electron-updater for app updates
6. **Settings UI** - Add settings page for database configuration

### Support

For issues or questions about the setup, check:
- Electron main process logs (F12 > Console when DevTools open)
- Backend logs in the terminal running `python main.py`
- Check that both backend (port 8000) and frontend are running
