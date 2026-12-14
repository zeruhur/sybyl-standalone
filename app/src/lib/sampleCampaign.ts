import { NoteFrontMatter } from "./types";

/** The onboarding sample: an original, system-neutral campaign played a few scenes in, so a new
 * player sees every kind of Lonelog line (scenes, actions, rolls, oracle questions, table results,
 * consequences, tags that change over time) and what the Dashboard and Scenes tab make of them. */
export const SAMPLE_FILE_NAME = "sample-campaign";

export function sampleCampaignFrontmatter(today: string): NoteFrontMatter {
  return {
    title: "The Salt Lantern",
    pc_name: "Wren",
    ruleset: "Any (2d6 vs 8 for risky actions)",
    genre: "Coastal mystery",
    themes: "Duty, the sea, things left unfinished",
    tone: "Quiet, windswept, a little eerie",
    session_type: "campaign",
    game_context: "",
    oracle_mode: "yes-no",
    scene_counter: 4,
    session_number: 2,
    start_date: today,
    last_update: today
  };
}

export const SAMPLE_CAMPAIGN_BODY = `# The Salt Lantern

(note: A sample campaign, played a few scenes in. Look at the Dashboard and Scenes tabs in the side panel, hover a tag, try reading mode, then play on with the composer below. Delete the note whenever you like.)

## Session 1

### S1 *Gull Point lighthouse, dusk*

Wren rows the last stretch to Gull Point with the tide behind her. The lantern at the top of the lighthouse has been dark for three nights, and the fishing boats won't go out without it.

\`\`\`
[PC:Wren|HP 6|Supply 3|apprentice keeper]
[L:Gull Point Lighthouse|dark|door ajar]
[Thread:Why did the lantern go out?|Open]
[Clock:Storm Front 1/6]

@ Tie the boat up on the slick rocks
d: 2d6=9 vs 8 -> Success
=> The boat holds. Wren climbs to the door, which stands open.

? Is anyone inside?
d: Oracle (Likely) d100=58 vs 65 -> Yes, but...
=> Someone was here, but not now: a cold stove, a plate of bread gone hard.
\`\`\`

The keeper's logbook lies open on the table. The last entry is three days old and stops in the middle of a sentence.

### S2 *The lantern room*

\`\`\`
@ Climb the spiral stairs in the dark
d: 2d6=5 vs 8 -> Fail
=> A step gives way. Wren catches the rail and tears her palm on it.
[PC:Wren|HP-1]
[Clock:Storm Front+1]

tbl: What's wrong with the lantern d6=6 -> Wick cut clean
=> Nobody ran out of oil. Someone put the light out on purpose.
[Thread:Why did the lantern go out?|Open>Closed]
[Thread:Who cut the wick?|Open]
[N:Oswin Hale|the keeper|missing]
\`\`\`

## Session 2

### S3 *The cliff path*

\`\`\`
[Track:Find Oswin 0/6]
[Timer:Daylight 3]

@ Follow the boot prints along the cliff path
d: 2d6=10 vs 8 -> Success
=> The prints lead to a fisherman's hut half-buried in dune grass.
[Track:Find Oswin+2]
[Timer:Daylight-1]

? Is the hut occupied?
d: Oracle (50/50) d100=81 vs 50 -> No, but...
=> Empty, but a fire was lit here this morning. Beside it, a pair of wick shears.
[PC:Wren|Supply-1]
\`\`\`

Wren pockets the shears. Out over the water, the storm wall is closer than it was an hour ago.

(note: What next? Ask the oracle where Oswin went, or press "What now?" in the composer.)
`;
