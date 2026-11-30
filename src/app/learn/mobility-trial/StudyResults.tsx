import study from "../../../../research/mobility-trial-results.json";
import styles from "./study-results.module.css";

function descendants(seed: number, mobility: number, food: string) {
  const rows = study.results.filter(row => row.seed === seed && row.food === food && row.mobility === mobility);
  if (rows.length !== 1) throw new Error(`Expected one measured result for ${seed}/${food}/${mobility}`);
  return rows[0].livingDescendantsAt180;
}

export function StudyResults() {
  return <section className={styles.study} aria-labelledby="mobility-study-heading">
    <p>Fixed-rule study · {study.engineVersion}</p>
    <h2 id="mobility-study-heading">What happened across ten seeds?</h2>
    <p>These are recorded runs, separate from the family on your board. For each seed we started the same grazer twice in each food condition. Only its starting mobility differed within each pair. We counted living descendants at generation {study.horizon}, excluding the founder.</p>
    {(["scarce", "rich"] as const).map(food => {
      const pairs = study.seeds.map(seed => ({seed, low: descendants(seed, 64, food), high: descendants(seed, 192, food)}));
      const lower = pairs.filter(pair => pair.high < pair.low).length;
      return <div key={food}><p><strong>{food === "scarce" ? "Scarce" : "Rich"} food:</strong> The higher-mobility founder left fewer living descendants in {lower} of {pairs.length} paired worlds.</p>
        <details><summary>Compare the {food}-food pairs</summary>
          <table><caption>Living descendants at generation {study.horizon}</caption><thead><tr><th scope="col">Seed</th><th scope="col">Mobility 64</th><th scope="col">Mobility 192</th></tr></thead><tbody>{pairs.map(({seed,low,high}) => <tr key={seed}><th scope="row">{seed}</th><td>{low}</td><td>{high}</td></tr>)}</tbody></table>
        </details></div>;
    })}
    <p>Both founders can move. In these rules higher mobility makes a move cheaper but raises upkeep even when a grazer stays put. Descendants can mutate. These counts compare starting traits in this simulation; they do not show that a particular mutation spread by natural selection.</p>
  </section>;
}
