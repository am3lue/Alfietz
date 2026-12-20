/**
 * Alfietz Coming Soon - Page Copy
 * All page text and feature data in one place
 * Voice: warm, confident, heritage-aware
 * Only claims the Alfietz owner has approved. Do not add features not on this list.
 */

/* Site */
export const SITE = {
  name: 'Alfietz',
  tagline: 'Weaving the future of heritage',
  url: 'alfietz.shop',
}

/* Roles */
export const ROLES = ['Shopper', 'Designer', 'Tailor', 'Other']
export type Role = (typeof ROLES)[number]

/* Hero Section */
export const hero = {
  title: 'Alfietz',
  tagline: 'Weaving the future of heritage',
  promise: 'Try outfits on inside the app, get suggestions, keep a closet, and share looks.',
  badge: 'Coming Soon',
}

/* Five Features */
export const FEATURES = [
  {
    id: 'tryon',
    number: '01',
    tab: 'Try-on',
    title: 'Visual try-on',
    description: 'Test clothes in the app instead of in a fitting room, and end up with a complete outfit.',
    caption: 'Swap pieces on the stage and see the whole outfit come together.',
  },
  {
    id: 'suggestions',
    number: '02',
    tab: 'For you',
    title: 'Outfit suggestions',
    description: 'Ideas based on your preferences and an algorithm.',
    caption: 'Outfit ideas that follow your taste.',
  },
  {
    id: 'closet',
    number: '03',
    tab: 'Closet',
    title: 'Personal closets',
    description: 'Keep your clothes in a closet, pick pieces, try them on and create outfits.',
    caption: 'Pick pieces from your own closet and build an outfit.',
  },
  {
    id: 'share',
    number: '04',
    tab: 'Gallery',
    title: 'Inspire and share',
    description: "Build looks from the gallery or from tailors' liked posts, and post them for other people to see.",
    caption: 'Find a look you love, build it, and post yours for others.',
  },
  {
    id: 'designers',
    number: '05',
    tab: 'Designers',
    title: 'Designer showcase',
    description: 'Designers announce their designs and show off their style as image-based combos that can be tried on.',
    caption: 'Designers show their style as combos you can try on.',
  },
]

/* Why Alfietz is different */
export const WHY_POINTS = [
  {
    title: 'A fitting room, a closet and a runway in one app',
    body: 'Try clothes on, keep your pieces together and see what designers are showing, all in one place.',
  },
  {
    title: 'Designers and clients in the same place',
    body: 'Designers show their work where people can discover it and try it on.',
  },
  {
    title: 'Try before you commit',
    body: 'See a look on screen before you decide on it.',
  },
]

/* Early-Access Signup */
export const signup = {
  title: 'Early Access',
  intro: 'Join the waiting list to be the first to experience Alfietz.',
  emailLabel: 'Email address',
  emailPlaceholder: 'you@email.com',
  roleLabel: 'Role',
  consent: "We'll only use your email to tell you when Alfietz opens.",
  button: 'Join Early Access',
}

/* Site Footer */
export const footer = {
  copyright: '&copy; 2026 Alfietz. All rights reserved.',
}
