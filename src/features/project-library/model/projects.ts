export type Project = {
  id: string
  name: string
  kind: 'Web' | 'Mobile' | 'Web + Mobile'
  scope: string
  summary: string
  contribution: string
  decision: string
  screenshots: readonly { id: string; title: string; caption: string; portrait?: boolean }[]
  highlights: readonly string[]
  stack: readonly string[]
  updated: string
  featured: boolean
  source: string
  demo?: string
}

export const projects: readonly Project[] = [
  {
    id: 'kostly', name: 'Kostly', kind: 'Web + Mobile', scope: 'Rental management',
    summary: 'Room and rent management for owners, with a mobile app for tenants.',
    contribution: 'I built the owner dashboard and tenant app. Owners assign rooms and review rent payments on the web. Tenants upload payment proof and send repair requests from their phones.',
    decision: 'The web and mobile apps share Supabase Auth and PostgreSQL. Row-level security limits tenants to their own records. Edge Functions call database transactions for room assignments and payment reviews, so those changes stay consistent.',
    screenshots: [
      { id: 'dashboard', title: 'Kostly · owner dashboard', caption: 'Revenue, room occupancy, overdue payments, and maintenance in the owner dashboard.' },
      { id: 'tenant', title: 'Kostly · tenant app', caption: 'Payment proof and maintenance requests in the tenant app.', portrait: true },
    ],
    highlights: ['Owners create tenant accounts. Tenants change their password on first login.', 'Room assignments link to tenant contracts.', 'Owners can reply to maintenance requests in the dashboard.'],
    stack: ['React', 'TypeScript', 'Flutter', 'Riverpod', 'Supabase'],
    updated: '2026-06-15', featured: true,
    source: 'https://github.com/1xterminal/Kostly', demo: 'https://kostly-zeta.vercel.app',
  },
  {
    id: 'iofestival', name: 'I/O Festival 2026', kind: 'Web', scope: 'Event website',
    summary: 'The I/O Festival 2026 website, now an archive of event photos and memories.',
    contribution: 'I worked on the festival website, including competition information, talk schedules, and sponsor pages. After the event, the site became a photo archive.',
    decision: 'The site uses Next.js, with Motion and Three.js for animation and MapLibre for venue maps. Competitions, talks, and sponsorships have their own sections so visitors can find the details for each program.',
    screenshots: [
      { id: 'archive', title: 'I/O Festival · event memories', caption: 'Post-event thank-you page with opening ceremony, audience, and winner photos.' },
      { id: 'closing', title: 'I/O Festival · closing and contact', caption: 'Closing page with the 2027 announcement, organizer logos, and event contact links.' },
    ],
    highlights: ['Competition pages cover Web Development, UI/UX Design, and Business Case.', 'The archive has event photos and a closing page announcing I/O Festival 2027.'],
    stack: ['Next.js', 'TypeScript', 'Tailwind CSS', 'Motion', 'Three.js'],
    updated: '2026-08-25', featured: true,
    source: 'https://github.com/1xterminal/webio26', demo: 'https://iofest.com',
  },
  {
    id: 'gainers', name: 'Gainers', kind: 'Mobile', scope: 'Health tracking',
    summary: 'A Flutter app for logging workouts, meals, water, sleep, and weight.',
    contribution: 'I led the project, planned the MVP, and built the core systems. My work covered the Flutter setup, authentication, onboarding, dashboard, profile management, reminders, and database design.',
    decision: 'I organized the Flutter project by feature using Clean Architecture and configured Riverpod and Supabase. I designed PostgreSQL tables for profiles, daily steps, food, water, sleep, and weight logs. Row-level security limits each user to their own data.',
    screenshots: [
      { id: 'daily', title: 'Gainers · daily summary', caption: 'Steps, calories, hydration, sleep, and weight on the home screen.', portrait: true },
      { id: 'login', title: 'Gainers · login', caption: 'Email and password login, Google sign-in, password reset, and registration.', portrait: true },
    ],
    highlights: [
      'Set up the project structure, core dependencies, and Git branching workflow for the team.',
      'Built email and password registration and login, Google sign-in, and required profile setup for new users.',
      'Built the dashboard that combines data from each feature, plus bottom navigation and routing.',
      'Built profile viewing and editing, with database upserts to save changes.',
      'Built NotificationService with flutter_local_notifications for scheduled hydration and activity reminders.',
    ],
    stack: ['Flutter', 'Dart', 'Riverpod', 'Supabase', 'PostgreSQL', 'flutter_local_notifications'],
    updated: '2025-12-01', featured: true,
    source: 'https://github.com/1xterminal/Gainers',
  },
  {
    id: 'monkeypos', name: 'MonkeyPOS Next', kind: 'Web', scope: 'Point of sale',
    summary: 'A point-of-sale app for checkout, stock management, and sales reports.',
    contribution: 'I worked on checkout and store administration. Cashiers build a cart, take payment, and issue a receipt. Administrators manage products, suppliers, and staff.',
    decision: 'Prisma connects the Next.js app to PostgreSQL. Checkout, stock, and refunds use the same transaction records. Separate cashier and administrator roles control access to sales and store management.',
    screenshots: [
      { id: 'checkout', title: 'MonkeyPOS · checkout', caption: 'Cart, payment, and receipt workflow for cashiers.' },
      { id: 'dashboard', title: 'MonkeyPOS · sales dashboard', caption: 'Sales totals, low-stock alerts, a seven-day sales chart, and recent transactions.' },
    ],
    highlights: ['Review sales history and process refunds.', 'Manage product categories and member records.', 'Check sales reports and low-stock alerts.'],
    stack: ['Next.js', 'TypeScript', 'Prisma', 'PostgreSQL', 'Bootstrap'],
    updated: '2026-03-07', featured: true,
    source: 'https://github.com/1xterminal/MonkeyPOS-next',
  },
  {
    id: 'breeze', name: 'BreezeWeather', kind: 'Web', scope: 'Weather dashboard',
    summary: 'Search a city, check the forecast, and save favorite locations.',
    contribution: 'I worked on city search, forecast views, and saved locations. The dashboard shows current conditions, hourly forecasts, and a seven-day outlook.',
    decision: 'Nominatim turns a city search into a location. Open-Meteo supplies the forecast for that location. Express renders the dashboard with EJS, and MongoDB stores accounts, favorites, and search history.',
    screenshots: [
      { id: 'forecast', title: 'BreezeWeather · weather dashboard', caption: 'Current weather, daily forecasts, temperature charts, wind status, and location history.' },
      { id: 'locations', title: 'BreezeWeather · saved locations', caption: 'City search and favorite locations.' },
    ],
    highlights: ['Save favorite cities and revisit past searches.', 'Convert temperatures between units.'],
    stack: ['Node.js', 'Express', 'EJS', 'Tailwind CSS', 'MongoDB'],
    updated: '2025-04-24', featured: false,
    source: 'https://github.com/1xterminal/breeze-next',
  },
]


