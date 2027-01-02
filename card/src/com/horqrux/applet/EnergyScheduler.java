package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;

/**
 * Energy-aware split-tap scheduler.
 *
 * Research basis: NFC energy harvesting power budgets (RF field at 13.56 MHz
 * delivers ~mW during a tap); ML-DSA stage costs differ (stage 1 NTT matrix-vec
 * is the most expensive). Rather than fixed 3-tap split, the card measures
 * harvested energy per tap and schedules as many stages as the budget allows.
 *
 * Energy model (per tap, conservative):
 *   - Stage 1 (w = A·y, NTT):  ~60% of tap budget
 *   - Stage 2 (challenge + z):   ~30% of tap budget
 *   - Stage 3 (encode sig):    ~10% of tap budget
 *
 * If a tap delivers more energy (strong coupling), the card can run stages
 * 1+2 in one tap; with weak coupling it may need one stage per tap. The phone
 * reads the card's reported budget and prompts the user accordingly.
 */
public class EnergyScheduler {

    // Relative energy cost per stage (sum = 100)
    public static final short COST_STAGE1 = 60;
    public static final short COST_STAGE2 = 30;
    public static final short COST_STAGE3 = 10;

    /**
     * Given the measured harvested energy (in arbitrary units, 100 = full tap),
     * return how many stages can run this tap.
     */
    public static short stagesForBudget(short energyUnits) {
        if (energyUnits >= 100) return 3;
        if (energyUnits >= 60) return 1;  // stage 1 only
        if (energyUnits >= 30) return 1;  // stage 2 only (if stage 1 done)
        return 0;
    }

    /**
     * Estimate taps needed for a given average energy per tap.
     */
    public static short estimateTaps(short avgEnergy) {
        short taps = 0;
        short budget = 0;
        short stage = 1;
        while (stage <= 3) {
            budget += avgEnergy;
            short cost = (stage == 1) ? COST_STAGE1 : (stage == 2) ? COST_STAGE2 : COST_STAGE3;
            if (budget >= cost) {
                budget -= cost;
                stage++;
            }
            taps++;
            if (taps > 20) break; // safety
        }
        return taps;
    }

    /** Report energy harvested this tap (card measures via ADC on the power rail). */
    public short measureHarvestedEnergy() {
        // Real impl: read PMIC/ADC value proportional to harvested RF energy
        return 100; // assume full budget in simulation
    }
}
