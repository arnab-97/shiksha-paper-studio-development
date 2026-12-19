import './storybook.css'

export const metadata = { title: 'Storybook Studio | shiksha.studio', description: 'Start with your own idea, write a private draft, and turn it into an illustrated book to share with your school.', robots: { index: false, follow: false } }

export default function StorybookLayout({ children }: { children: React.ReactNode }) {
  return <div className="portal-page storybook font-sans">{children}</div>
}
