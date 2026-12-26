export const animatedFrames = [
  { id: 'frame-aurora', name: 'Aurora Pulse', cost: 45, description: 'Sea-glass ribbons circle a softly lit rim.', swatch: '#74e5c1' },
  { id: 'frame-cosmic', name: 'Cosmic Orbit', cost: 80, description: 'Tiny satellites trace a ring of midnight blue.', swatch: '#8faaff' },
  { id: 'frame-ember', name: 'Golden Ember', cost: 110, description: 'An ember-bright ring with a slow flicker.', swatch: '#f3aa60' },
  { id: 'frame-prism', name: 'Prism Shimmer', cost: 160, description: 'Faceted ribbons catch a passing band of light.', swatch: '#f0aadc' },
] as const

export const animatedBanners = [
  { id: 'banner-starlight', name: 'Starlight Drift', cost: 50, description: 'Silver constellations drift over a quiet midnight skyline.', swatch: '#819cec', image: '/student/banner-starlight.webp' },
  { id: 'banner-waves', name: 'Sunset Waves', cost: 85, description: 'Coral dusk rolls over layers of ocean.', swatch: '#f2a78b', image: '/student/banner-waves.webp' },
  { id: 'banner-lanterns', name: 'Floating Lanterns', cost: 120, description: 'Amber lanterns rise above an evening river.', swatch: '#efba76', image: '/student/banner-lanterns.webp' },
  { id: 'banner-horizon', name: 'Neon Horizon', cost: 165, description: 'A ribbon of light traces an electric-blue horizon.', swatch: '#78ddeb', image: '/student/banner-horizon.webp' },
] as const

export const animatedThemes = [
  { id: 'theme-nebula', name: 'Midnight Nebula', cost: 65, description: 'Deep ink with a slow constellation-blue shimmer.', swatch: '#b4bfff' },
  { id: 'theme-sakura', name: 'Sakura Breeze', cost: 90, description: 'Petal-pink highlights on a soft plum canvas.', swatch: '#f6b5d0' },
  { id: 'theme-ocean', name: 'Deep Ocean Glow', cost: 130, description: 'Tidal teal light over a rich ocean-blue canvas.', swatch: '#87e7e6' },
  { id: 'theme-dawn', name: 'Solar Dawn', cost: 175, description: 'Warm copper and apricot, with a softly rising light.', swatch: '#ffc899' },
] as const

const themes = new Map<string, string>([
  ['theme-slate', 'Slate'], ['theme-forest', 'Deep Forest'], ['theme-marigold', 'Marigold'],
  ...animatedThemes.map(theme => [theme.id, theme.name] as const),
])

export const studyThemeName = (theme: string) => themes.get(theme) ?? 'Slate'
export const validStudyTheme = (theme: string | null | undefined) => theme && themes.has(theme) ? theme : 'theme-slate'
