import Link from "next/link";
import { FamilyHeader } from "@/components/FamilyHeader";
import { guideGroups, guides } from "./content";
import { publicDocuments } from "../project-docs/content";

export const metadata = { title: "Documentation · LifePot", description: "Quick start, practical player guides, developer reference and deterministic engine internals.", alternates: { canonical: "/learn" } };
export default function LearnIndex() {
  return <main className="learn-shell"><FamilyHeader feedbackPath="/learn" skipTarget="learn-content" />
    <div className="learn-toolbar"><Link href="/">← LifePot overview</Link></div>
    <section id="learn-content" tabIndex={-1} className="learn-intro"><p className="learn-kicker">PLAY · UNDERSTAND · BUILD</p><h1>LifePot documentation</h1><p>Start with a first world, investigate its history, then explore the contracts and internals. In adaptive worlds, Jev responds to the ecology through supported environmental changes and evolutionary policies, not direct control of individual organisms. Local rules govern life; recorded decisions make replay reproducible, not a biological forecast.</p><Link className="overview-primary" href="/play">Play the game<span aria-hidden="true"> →</span></Link><p>Prefer a guided introduction? <Link href="/learn/walkthrough">Watch the LifePot product walkthrough</Link>.</p></section>
    {guideGroups.map(group => <section key={group} className="learn-group" aria-label={group}><h2>{group}</h2><nav className="learn-grid" aria-label={`${group} pages`}>{guides.filter(guide => guide.group === group).map(guide => <article className="learn-card" key={guide.slug}><h3><Link href={`/learn/${guide.slug}`}>{guide.title}</Link></h3><p>{guide.description}</p><Link className="learn-card-link" href={`/learn/${guide.slug}`}>Read guide ↗</Link><Link className="learn-download" href={`/learn/${guide.slug}/markdown`}>Download Markdown ↓</Link></article>)}</nav></section>)}
    <section className="learn-group" aria-label="Playable experiments"><h2>Playable experiments</h2><nav className="learn-grid" aria-label="Playable experiments"><article className="learn-card"><h3><Link href="/learn/mobility-trial">Mobility in a grazer family</Link></h3><p>Follow a grazer and its offspring. Change the founder’s mobility, replay the same world, and compare your family with ten matched worlds.</p><Link className="learn-card-link" href="/learn/mobility-trial">Play this experiment ↗</Link></article></nav></section>
    <nav className="learn-footer" aria-label="Project source documents">{publicDocuments.map(document => <Link key={document.slug} href={`/project-docs/${document.slug}`}>{document.title} ↗</Link>)}</nav>
    <footer className="learn-footer"><Link href="/">← Return to overview</Link><Link href="/learn/quick-start">Next — Quick start →</Link><Link href="/llms.txt">Agent documentation map</Link></footer>
  </main>;
}
