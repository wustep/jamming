/** From `beat` on, each beat is `slope` longer than the one before. */
interface Leg {
  beat: number;
  time: number;
  spb: number;
  slope: number;
}

/** Where every beat of a movement falls on the audio clock. A change of pace is
 * spread over a phrase, so the band leans into it instead of jumping. */
export class Pulse {
  private legs: Leg[];

  constructor(start: number, spb: number) {
    this.legs = [{ beat: 0, time: start, spb, slope: 0 }];
  }

  /** Ease to a new beat length. Turns are added in order, each after the last has settled. */
  turn(beat: number, spb: number, over: number) {
    const from = this.spb(beat);
    const time = this.time(beat);
    this.legs.push(
      { beat, time, spb: from, slope: (spb - from) / over },
      { beat: beat + over, time: time + over * (from + spb) / 2, spb, slope: 0 },
    );
  }

  private leg(by: "beat" | "time", at: number) {
    return this.legs.findLast((leg) => leg[by] <= at) ?? this.legs[0];
  }

  spb(beat: number) {
    const leg = this.leg("beat", beat);
    return leg.spb + leg.slope * (beat - leg.beat);
  }

  time(beat: number) {
    const leg = this.leg("beat", beat);
    const x = beat - leg.beat;
    return leg.time + x * (leg.spb + leg.slope * x / 2);
  }

  beat(time: number) {
    const leg = this.leg("time", time);
    const t = time - leg.time;
    // The root of time() above, in the form that stays exact on a steady beat.
    return leg.beat + 2 * t / (leg.spb + Math.sqrt(leg.spb ** 2 + 2 * leg.slope * t));
  }
}
