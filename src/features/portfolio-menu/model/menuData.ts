import { contactProfileUrl } from '../../../shared/contact'

export const categories = ['About', 'Projects', 'Skills', 'Contact'] as const

export const sections: Record<(typeof categories)[number], readonly string[]> = {
  Projects: ['All projects', 'Featured', 'Web projects'],
  About: ['About', 'Approach'],
  Skills: ['Web', 'Mobile', 'Backend'],
  Contact: ['GitHub'],
}

type Detail = { kicker: string; paragraphs: readonly string[]; link?: { label: string; href: string } }
export const details: Record<string, Detail> = {
  About: {
    kicker: '@1xterminal',
    paragraphs: [
      'I build web and mobile apps as 1xterminal. Most of my work sits in React, Next.js, and Flutter, including Kostly, MonkeyPOS, Gainers, and the I/O Festival site.',
      'I prefer ambitious ideas built on small, plain systems. If a layer does not earn its keep, I delete it.',
    ],
    link: { label: 'GitHub', href: contactProfileUrl },
  },
  Approach: {
    kicker: 'How I work',
    paragraphs: [
      'I start from what the app actually needs to do. If native HTML, CSS, or a database rule already solves the problem, I use that before pulling in a library.',
      'I organize code by feature and test the behavior users hit. Shared helpers wait until two real screens need them.',
    ],
  },
  Web: {
    kicker: 'React · Next.js · TypeScript',
    paragraphs: [
      'My web work is mostly React, Next.js, and TypeScript. In Kostly, I built the dashboard where owners assign rooms and review rent payments.',
      'MonkeyPOS covers checkout and stock management. For I/O Festival, I worked on event pages with animation and venue maps. The site now hosts the event archive.',
    ],
  },
  Mobile: {
    kicker: 'Flutter · Dart',
    paragraphs: [
      'I use Flutter for mobile apps. I led Gainers and built its core systems, including authentication, onboarding, the dashboard, profile editing, and scheduled reminders.',
      'I set up its feature-first architecture with Riverpod and Supabase. I also built the Kostly tenant app, where tenants upload payment proof and request repairs.',
    ],
  },
  Backend: {
    kicker: 'PostgreSQL · Supabase · Node.js',
    paragraphs: [
      'In Kostly, the web dashboard and tenant app share one Supabase backend. Access rules limit tenants to their own records. Database transactions keep room assignments and payment reviews consistent.',
      'For Gainers, I designed the PostgreSQL tables for profiles and health logs, and wrote the row-level security policies that separate user data.',
      'MonkeyPOS uses Prisma and PostgreSQL for stock and sales. BreezeWeather uses Express and MongoDB for accounts, saved cities, and search history.',
    ],
  },
  GitHub: {
    kicker: '@1xterminal',
    paragraphs: ['My projects and their source code are on GitHub. You can find me there as 1xterminal.'],
    link: { label: 'github.com/1xterminal', href: contactProfileUrl },
  },
}


