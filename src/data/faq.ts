// FAQ copy (MASTER_PROMPT Part G). Slugs give #faq-<slug> deep links.
export interface Faq { q: string; a: string; slug: string }
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const items: Omit<Faq, 'slug'>[] = [
  { q: 'Is this a product I can buy?', a: 'No. It is a student-built prototype. We are looking for partners to help us test it safely before anything else.' },
  { q: 'Who flies the drones?', a: "In testing, the scout drone is flown manually and the delivery drone flies itself on a planned route. Under India's Drone Rules, flights outside approved research premises need a pilot with a DGCA Remote Pilot Certificate, so an adult certified pilot will be in command for any field trial." },
  { q: 'What can it carry?', a: "Light packages such as first-aid kits or medicines. We're re-measuring the exact payload limit on a thrust stand." },
  { q: "What happens if the drop zone isn't safe?", a: 'The operator aborts the mission. The next-generation interlock will also refuse to release on its own if its checks fail.' },
  { q: 'Is it safe to drop things from a drone?', a: 'Only over a cleared zone with no people in it. All our tests used dummy payloads on empty ground.' },
  { q: 'How can my organisation help?', a: 'Review our design, write a letter of support if you think it\'s worth testing, or host a supervised trial. The form on the partners page takes two minutes.' },
  { q: 'Are you a company?', a: "Skylab Dynamics is a student team entered in the Conrad Challenge 2026-27. It isn't a registered company yet." },
];
export const faq: Faq[] = items.map((i) => ({ ...i, slug: slug(i.q) }));
