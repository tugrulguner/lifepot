// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createSimulation } from "@/game/world";
import { createRunEvidence } from "@/game/run-evidence";
import { defaultConfig } from "@/game/setup";
import { CreatureInspector } from "./CreatureInspector";

describe("creature inspector summary", () => {
  it("shows only measured inherited trait differences to the living identified parent", () => {
    const state = createSimulation({ seed: 17, config: defaultConfig() });
    const parent = state.guild.findIndex(Boolean), child = state.guild.findIndex(alive => !alive);
    state.guild[child] = state.guild[parent]; state.organismId[child] = 9999; state.parentId[child] = state.organismId[parent];
    state.traits.set(state.traits.slice(parent * 5, parent * 5 + 5), child * 5);
    state.traits[child * 5 + 2] = Math.min(255, state.traits[parent * 5 + 2] + 3);
    render(<CreatureInspector state={state} index={child} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    const comparison = screen.getByRole("region", { name: "Inherited trait comparison" });
    expect(comparison).toHaveTextContent(`living parent #${state.organismId[parent]}`);
    expect(comparison).toHaveTextContent(`Mobility: parent ${state.traits[parent * 5 + 2]} → offspring ${state.traits[child * 5 + 2]}`);
    expect(comparison).not.toHaveTextContent("Energy");
  });
  it("states when an identified parent's measured traits are unavailable", () => {
    const state = createSimulation({ seed: 17, config: defaultConfig() });
    const child = state.guild.findIndex(Boolean); state.parentId[child] = 123456;
    render(<CreatureInspector state={state} index={child} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    expect(screen.getByRole("region", { name: "Inherited trait comparison" })).toHaveTextContent("Parent #123456 is not present");
  });
  it("lets the player explicitly follow the inspected organism's founder family", () => {
    const state = createSimulation({ seed: 17, config: defaultConfig() });
    const index = state.guild.findIndex(Boolean);
    const onFollow = vi.fn();
    render(<CreatureInspector state={state} index={index} followed={null} onFollow={onFollow} onClear={() => {}} onPick={() => {}} />);
    expect(screen.getByRole("button", { name: `Follow founder lineage #${state.lineage[index]}` })).toBeInTheDocument();
    expect(onFollow).not.toHaveBeenCalled();
    screen.getByRole("button", { name: `Follow founder lineage #${state.lineage[index]}` }).click();
    expect(onFollow).toHaveBeenCalledWith(state.lineage[index]);
  });

  it("magnifies the inspected role symbol and measured energy without inventing anatomy", () => {
    const state = createSimulation({ seed: 17, config: defaultConfig() });
    const index = state.guild.findIndex(Boolean);
    const role = state.config.rules!.species[state.ruleSpecies[index] - 1].role;
    render(<CreatureInspector state={state} index={index} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    expect(screen.getByRole("img", { name: `${role} role symbol` })).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Organism energy" })).toHaveAttribute("value", String(state.energy[index]));
    expect(screen.getByText("Symbol shows feeding role, not biological anatomy.")).toBeInTheDocument();
  });
  afterEach(cleanup);
  it("keeps current energy and age in the compact summary", () => {
    const state = createSimulation({ seed: 17, config: defaultConfig() });
    const index = state.guild.findIndex(Boolean);
    render(<CreatureInspector state={state} index={index} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    expect(screen.getByRole("region", { name: "Organism and family summary" })).toHaveTextContent(`Energy ${state.energy[index].toFixed(1)} / 255`);
    expect(screen.getByRole("region", { name: "Organism and family summary" })).toHaveTextContent(`Age ${state.age[index]} ticks`);
  });
  it("keeps following available while detailed measurements start collapsed", () => {
    const state = createSimulation({ seed: 17, config: defaultConfig() });
    const index = state.guild.findIndex(Boolean);
    render(<CreatureInspector state={state} index={index} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    const measurements = screen.getByText("Heritable variant").closest("details");
    expect(measurements).not.toBeNull();
    expect(measurements).not.toHaveAttribute("open");
    expect(screen.getByRole("button", { name: /Follow founder lineage/ }).closest("details")).toBeNull();
    expect(screen.getByRole("button", { name: "Clear inspection" }).closest("details")).toBeNull();
  });
  it("shows compact organism and founder-family context without removing detailed inspection", () => {
    const state = createSimulation({ seed: 17, config: defaultConfig() });
    const index = state.guild.findIndex(Boolean);
    render(<CreatureInspector state={state} index={index} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    expect(screen.getByRole("region", { name: "Organism and family summary" })).toBeInTheDocument();
    expect(screen.getByText(/Species [AB] · .* · founder lineage #/)).toBeInTheDocument();
    expect(screen.getByText("Detailed organism inspection")).toBeInTheDocument();
    expect(screen.getByText("Heritable variant")).toBeInTheDocument();
  });

  it("retains a followed-family extinction milestone after every member disappears", () => {
    const state = createSimulation({ seed: 19, config: defaultConfig() });
    const founder = state.guild.findIndex(Boolean);
    const lineage = state.lineage[founder];
    const extinct = { ...state, guild: state.guild.slice() };
    extinct.guild.fill(0);
    render(<CreatureInspector state={extinct} index={null} followed={lineage} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent(`Following founder lineage #${lineage}`);
    expect(screen.getByRole("status")).toHaveTextContent("No living family members remain. This lineage is extinct");
    expect(screen.getByRole("button", { name: "Stop following" })).toBeInTheDocument();
  });

  it("shows a compact live family count for the inspected founder lineage", () => {
    const state = createSimulation({ seed: 21, config: defaultConfig() });
    const index = state.guild.findIndex(Boolean);
    render(<CreatureInspector state={state} index={index} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
    const summary = screen.getByRole("region", { name: "Organism and family summary" });
    expect(summary).toHaveTextContent(`${state.guild.reduce((n, alive, i) => n + Number(Boolean(alive && state.lineage[i] === state.lineage[index])), 0)} living family`);
  });
});

it("shows retained configured-species and followed-family milestones live, after clearing inspection and unpinning", () => {
  const state = createSimulation({ seed: 42, config: defaultConfig() });
  const evidence = {
    ...createRunEvidence(state),
    firstExtinction: [{ speciesId: "A", generation: 7 }],
    lineageExtinction: [{ lineage: 12, generation: 9 }],
  };
  const { rerender } = render(<CreatureInspector state={{ ...state, generation: 9 }} evidence={evidence} index={null} followed={12} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
  const milestones = screen.getByRole("region", { name: "Observed extinction milestones" });
  expect(milestones).toHaveAttribute("aria-live", "polite");
  expect(milestones).toHaveTextContent("Species A first observed extinct at generation 7");
  expect(milestones).toHaveTextContent("Founder lineage #12 first observed extinct at generation 9");
  rerender(<CreatureInspector state={{ ...state, generation: 15 }} evidence={evidence} index={null} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
  expect(milestones).toHaveTextContent("Founder lineage #12 first observed extinct at generation 9");
  rerender(<CreatureInspector state={{ ...state, generation: 16 }} evidence={evidence} index={state.guild.findIndex(Boolean)} followed={null} onFollow={() => {}} onClear={() => {}} onPick={() => {}} />);
  expect(milestones.compareDocumentPosition(screen.getByText("Detailed organism inspection")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
