# ForBien HQ Web Dashboard

Emergency command dashboard for ForBien's tactical mesh communication system. Built with React, Vite, and Supabase for real-time emergency monitoring and response.

## Features

- **Live SOS Feed**: Real-time incoming emergency alerts with status tracking
- **Emergency Map**: Interactive map showing GPS locations of emergencies
- **Missing Persons**: Track and manage missing person reports
- **Incident Statistics**: Comprehensive analytics and performance metrics
- **Real-time Updates**: Supabase real-time subscriptions for instant data sync
- **Status Management**: Update incident status (Pending, Acknowledged, Dispatched, On Scene, Resolved)
- **User Replies**: Send direct replies to emergency reporters
- **Responsive Design**: Optimized for laptop and desktop screens

## Technology Stack

- **Frontend**: React 18, Vite
- **Styling**: Tailwind CSS
- **Backend**: Supabase (PostgreSQL, Real-time, Auth)
- **Maps**: Leaflet, React Leaflet
- **Routing**: React Router DOM
- **Icons**: Lucide React
- **Date Handling**: date-fns

## Prerequisites

- Node.js 18+ and npm/yarn/pnpm
- Supabase project with required tables
- Supabase project URL and anon key

## Installation

1. **Clone the repository** (if not already in the project):
```bash
cd forbien-hq-web
```

2. **Install dependencies**:
```bash
npm install
```

3. **Set up environment variables**:
```bash
cp .env.example .env
```

Edit `.env` and add your Supabase credentials:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

4. **Start the development server**:
```bash
npm run dev
```

The dashboard will be available at `http://localhost:3000`

## Database Setup

Ensure your Supabase project has the following tables:

### Required Tables

1. **hq_sos_alerts** - SOS emergency reports
2. **hq_incidents** - Incident management
3. **hq_rescue_requests** - Rescue operation requests
4. **hq_missing_persons** - Missing person reports
5. **hq_sighting_reports** - Sighting reports for missing persons
6. **hq_mesh_nodes** - Mesh network node status
7. **hq_user_locations** - User location tracking
8. **hq_incident_timeline** - Incident timeline events
9. **hq_incident_chat** - Incident communication logs

### Table Schema Example (hq_sos_alerts)

```sql
CREATE TABLE hq_sos_alerts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT,
  message TEXT,
  priority TEXT CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  status TEXT CHECK (status IN ('PENDING', 'ACKNOWLEDGED', 'DISPATCHED', 'ON_SCENE', 'RESOLVED', 'CANCELLED')),
  latitude DECIMAL(10, 6),
  longitude DECIMAL(10, 6),
  contact_number TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Usage

### Login

The dashboard requires authentication. For demonstration purposes, you can:
- Use Supabase Auth with your existing user accounts
- Create a test user in Supabase Auth

### Dashboard Navigation

- **SOS Alerts**: View and manage incoming emergency reports
- **Emergency Map**: Visual representation of emergency locations
- **Missing Persons**: Track missing person cases
- **Statistics**: View performance metrics and analytics

### Managing Incidents

1. **View Details**: Click on any emergency to view full details
2. **Update Status**: Change incident status using the dropdown or status buttons
3. **Send Reply**: Send messages directly to emergency reporters
4. **Track Location**: View GPS coordinates and open in Google Maps

## Real-time Features

The dashboard uses Supabase real-time subscriptions to:
- Receive instant updates when new SOS alerts are created
- Track status changes in real-time
- Monitor missing person reports as they're updated
- Sync incident timeline events instantly

## Building for Production

```bash
npm run build
```

The optimized production build will be in the `dist` directory.

## Preview Production Build

```bash
npm run preview
```

## Deployment

### Vercel

1. Push your code to GitHub
2. Import project in Vercel
3. Add environment variables in Vercel dashboard
4. Deploy

### Netlify

1. Push your code to GitHub
2. Import project in Netlify
3. Add environment variables in Netlify dashboard
4. Deploy

### Static Hosting

Build the project and deploy the `dist` folder to any static hosting service (GitHub Pages, AWS S3, etc.).

## Troubleshooting

### Supabase Connection Issues

- Verify your Supabase URL and anon key are correct
- Check that your Supabase project is active
- Ensure Row Level Security (RLS) policies allow access

### Map Not Loading

- Check browser console for Leaflet errors
- Ensure internet connection for map tiles
- Verify GPS coordinates are present in data

### Real-time Updates Not Working

- Verify Supabase real-time is enabled for your project
- Check that tables have real-time subscriptions enabled
- Review browser console for subscription errors

## Browser Compatibility

- Chrome/Edge (recommended)
- Firefox
- Safari

## Performance

The dashboard is optimized for:
- Laptop screens (1366x768 and above)
- Desktop monitors (1920x1080 and above)
- Modern browsers with JavaScript enabled

## Security

- All data transmission uses HTTPS
- Supabase provides built-in authentication
- Row Level Security (RLS) should be configured on Supabase tables
- Environment variables should never be committed to version control

## Support

For issues or questions:
- Check the Supabase documentation for database setup
- Review browser console for error messages
- Ensure all dependencies are correctly installed

## License

Proprietary - ForBien Venture

---

**ForBien HQ Dashboard** - Emergency Command & Control System
