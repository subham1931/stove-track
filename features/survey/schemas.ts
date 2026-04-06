import { z } from 'zod';

export const householdStepSchema = z.object({
  householdName: z.string().trim().min(2, 'Enter the household name'),
  /** Optional when the field is disabled in the UI. */
  aadhaarDigits: z
    .string()
    .refine((s) => s.length === 0 || /^\d{12}$/.test(s), {
      message: 'If entered, Aadhaar must be exactly 12 digits',
    }),
});

export const locationStepSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
});

/** Stove type is fixed when the picker is disabled in the wizard. */
export const WIZARD_STOVE_TYPE_DISABLED_VALUE = 'Not specified' as const;

export const stoveStepSchema = z.object({
  stoveType: z.string().min(1, 'Select stove type'),
  stoveNotes: z.string().optional(),
});

export const photoStepSchema = z.object({
  photoUri: z.string().min(1, 'Take a photo of the stove'),
});

export const fullSurveySchema = z
  .object({
    householdName: householdStepSchema.shape.householdName,
    aadhaarDigits: householdStepSchema.shape.aadhaarDigits,
    latitude: locationStepSchema.shape.latitude,
    longitude: locationStepSchema.shape.longitude,
    stoveType: stoveStepSchema.shape.stoveType,
    stoveNotes: stoveStepSchema.shape.stoveNotes,
    photoUri: photoStepSchema.shape.photoUri,
  })
  .refine((d) => Math.abs(d.latitude) > 1e-5 && Math.abs(d.longitude) > 1e-5, {
    path: ['latitude'],
    message: 'GPS location is required',
  })
  .refine((d) => d.photoUri.trim().length > 0, {
    path: ['photoUri'],
    message: 'Stove photo is required',
  });

export type SurveyFormValues = z.infer<typeof fullSurveySchema>;
