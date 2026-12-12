import { createAvatar } from '@dicebear/core'
import type { Options as CoreOptions } from '@dicebear/core'
import * as avataaars from '@dicebear/avataaars'
import type { Options as AvataaarsOptions } from '@dicebear/avataaars'
import type { ManualAvatarSettings } from './student-avatar-options'

export function createManualAvatar(settings: ManualAvatarSettings) {
  const options: CoreOptions & AvataaarsOptions = {
    seed: settings.seed,
    size: 512,
    style: ['default'],
    top: [settings.hairStyle],
    hairColor: [settings.hairColor],
    hatColor: [settings.hairColor],
    facialHairColor: [settings.hairColor],
    accessoriesColor: [settings.hairColor],
    skinColor: [settings.skinTone],
    eyes: [settings.eyes],
    eyebrows: [settings.eyebrows],
    mouth: [settings.expression],
    accessories: settings.accessory === 'none' ? ['round'] : [settings.accessory],
    accessoriesProbability: settings.accessory === 'none' ? 0 : 100,
    facialHair: settings.facialHair === 'none' ? ['beardLight'] : [settings.facialHair],
    facialHairProbability: settings.facialHair === 'none' ? 0 : 100,
    clothing: [settings.outfit],
    clothingGraphic: settings.outfitDetail === 'none' ? [] : [settings.outfitDetail],
    clothesColor: [settings.outfitColor],
    backgroundColor: [settings.backgroundColor],
  }

  return createAvatar(avataaars, options)
}
