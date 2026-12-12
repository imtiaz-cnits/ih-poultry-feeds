import prisma from "@/lib/prisma";

export type StageAgeDomain = "POULTRY" | "FISH";

export interface StageAgeConfig {
  /** 1st stage (বাচ্চা / পোনা): 0 to stage1MaxDays (inclusive) */
  stage1MaxDays: number;
  /** 2nd stage (মাঝারি): (stage1MaxDays + 1) to stage2MaxDays (inclusive); 3rd stage (বড়): >= stage2MaxDays + 1 */
  stage2MaxDays: number;
  /** Average weight in grams for Stage 1 (বাচ্চা / পোনা) */
  stage1WeightG: number;
  /** Average weight in grams for Stage 2 (মাঝারি) */
  stage2WeightG: number;
  /** Average weight in grams for Stage 3 (বড়) */
  stage3WeightG: number;
  /** Whether custom 3-stage weights have been explicitly saved */
  customWeightsEnabled?: boolean;
}

export const DEFAULT_POULTRY_STAGE_CONFIG: StageAgeConfig = {
  stage1MaxDays: 44,
  stage2MaxDays: 119,
  stage1WeightG: 45,
  stage2WeightG: 850,
  stage3WeightG: 1600,
  customWeightsEnabled: false,
};

export const DEFAULT_FISH_STAGE_CONFIG: StageAgeConfig = {
  stage1MaxDays: 44,
  stage2MaxDays: 119,
  stage1WeightG: 20,
  stage2WeightG: 500,
  stage3WeightG: 1500,
  customWeightsEnabled: false,
};

export const DEFAULT_STAGE_AGE_CONFIG: StageAgeConfig = DEFAULT_POULTRY_STAGE_CONFIG;

export function getDefaultStageAgeConfig(domain: StageAgeDomain): StageAgeConfig {
  return domain === "FISH"
    ? { ...DEFAULT_FISH_STAGE_CONFIG }
    : { ...DEFAULT_POULTRY_STAGE_CONFIG };
}

function getCacheKey(domain: StageAgeDomain): string {
  return domain === "POULTRY" ? "STAGE_AGE_CONFIG_POULTRY" : "STAGE_AGE_CONFIG_FISH";
}

export function normalizeStageAgeConfig(
  input?: Partial<StageAgeConfig> | null,
  domain: StageAgeDomain = "POULTRY"
): StageAgeConfig {
  const defaults = getDefaultStageAgeConfig(domain);
  const raw1 = Number(input?.stage1MaxDays);
  const raw2 = Number(input?.stage2MaxDays);
  const rawW1 = Number(input?.stage1WeightG);
  const rawW2 = Number(input?.stage2WeightG);
  const rawW3 = Number(input?.stage3WeightG);

  const stage1MaxDays =
    Number.isFinite(raw1) && raw1 >= 1 ? Math.floor(raw1) : defaults.stage1MaxDays;
  const stage2MaxDays =
    Number.isFinite(raw2) && raw2 > stage1MaxDays
      ? Math.floor(raw2)
      : Math.max(stage1MaxDays + 1, defaults.stage2MaxDays);

  const stage1WeightG =
    Number.isFinite(rawW1) && rawW1 > 0 ? Math.round(rawW1) : defaults.stage1WeightG;
  const stage2WeightG =
    Number.isFinite(rawW2) && rawW2 > 0 ? Math.round(rawW2) : defaults.stage2WeightG;
  const stage3WeightG =
    Number.isFinite(rawW3) && rawW3 > 0 ? Math.round(rawW3) : defaults.stage3WeightG;

  return {
    stage1MaxDays,
    stage2MaxDays,
    stage1WeightG,
    stage2WeightG,
    stage3WeightG,
    customWeightsEnabled: Boolean(input?.customWeightsEnabled),
  };
}

export async function getStageAgeConfig(domain: StageAgeDomain): Promise<StageAgeConfig> {
  try {
    const row = await prisma.cache.findUnique({
      where: { key: getCacheKey(domain) },
    });
    if (!row?.value) return getDefaultStageAgeConfig(domain);
    const parsed = JSON.parse(row.value);
    return normalizeStageAgeConfig(parsed, domain);
  } catch {
    return getDefaultStageAgeConfig(domain);
  }
}

export async function saveStageAgeConfig(
  domain: StageAgeDomain,
  input: Partial<StageAgeConfig>
): Promise<StageAgeConfig> {
  const normalized = normalizeStageAgeConfig(input, domain);
  const key = getCacheKey(domain);

  await prisma.cache.upsert({
    where: { key },
    create: {
      key,
      value: JSON.stringify(normalized),
      expiration: 2147483647,
    },
    update: {
      value: JSON.stringify(normalized),
      expiration: 2147483647,
    },
  });

  return normalized;
}
