export const avatarGenderChoices = [
  { value: 'unspecified', label: 'No preference' },
  { value: 'boy', label: 'Boy' },
  { value: 'girl', label: 'Girl' },
  { value: 'nonbinary', label: 'Nonbinary' },
] as const

export type AvatarGender = (typeof avatarGenderChoices)[number]['value']

export function isAvatarGender(value: unknown): value is AvatarGender {
  return avatarGenderChoices.some(choice => choice.value === value)
}

export const avatarChoices = {
  hairStyle: [
    { value: 'shortWaved', label: 'Soft waves' },
    { value: 'shortCurly', label: 'Short curls' },
    { value: 'bob', label: 'Bob' },
    { value: 'longButNotTooLong', label: 'Long layers' },
    { value: 'shavedSides', label: 'Undercut' },
    { value: 'bigHair', label: 'Big hair' },
    { value: 'hat', label: 'Cap' },
    { value: 'winterHat1', label: 'Beanie' },
    { value: 'hijab', label: 'Hijab' },
    { value: 'turban', label: 'Turban' },
  ],
  hairColor: [
    { value: '2c1b18', label: 'Espresso' },
    { value: '4a312c', label: 'Chestnut' },
    { value: 'b58143', label: 'Honey' },
    { value: 'c93305', label: 'Copper' },
    { value: 'd6b370', label: 'Golden' },
    { value: '929598', label: 'Silver' },
    { value: 'e8e1e1', label: 'Platinum' },
  ],
  skinTone: [
    { value: '614335', label: 'Deep' },
    { value: 'ae5d29', label: 'Rich brown' },
    { value: 'd08b5b', label: 'Warm tan' },
    { value: 'edb98a', label: 'Golden beige' },
    { value: 'ffdbb4', label: 'Light' },
  ],
  eyes: [
    { value: 'default', label: 'Bright' },
    { value: 'happy', label: 'Happy' },
    { value: 'hearts', label: 'Heart eyes' },
    { value: 'wink', label: 'Wink' },
    { value: 'side', label: 'Side-eye' },
    { value: 'surprised', label: 'Surprised' },
    { value: 'squint', label: 'Squint' },
    { value: 'closed', label: 'Closed' },
  ],
  eyebrows: [
    { value: 'defaultNatural', label: 'Natural' },
    { value: 'raisedExcitedNatural', label: 'Raised' },
    { value: 'flatNatural', label: 'Straight' },
    { value: 'sadConcernedNatural', label: 'Soft' },
    { value: 'upDownNatural', label: 'Playful' },
  ],
  expression: [
    { value: 'smile', label: 'Smile' },
    { value: 'twinkle', label: 'Twinkle' },
    { value: 'tongue', label: 'Cheeky' },
    { value: 'default', label: 'Chill' },
    { value: 'serious', label: 'Serious' },
    { value: 'eating', label: 'Snack time' },
    { value: 'concerned', label: 'Thoughtful' },
  ],
  accessory: [
    { value: 'none', label: 'No extras' },
    { value: 'round', label: 'Round glasses' },
    { value: 'prescription02', label: 'Square glasses' },
    { value: 'sunglasses', label: 'Sunnies' },
    { value: 'wayfarers', label: 'Wayfarers' },
    { value: 'eyepatch', label: 'Eyepatch' },
  ],
  facialHair: [
    { value: 'none', label: 'None' },
    { value: 'beardLight', label: 'Light beard' },
    { value: 'beardMedium', label: 'Full beard' },
    { value: 'moustacheFancy', label: 'Curly moustache' },
    { value: 'moustacheMagnum', label: 'Classic moustache' },
  ],
  outfit: [
    { value: 'hoodie', label: 'Hoodie' },
    { value: 'shirtCrewNeck', label: 'Crew tee' },
    { value: 'graphicShirt', label: 'Graphic tee' },
    { value: 'collarAndSweater', label: 'Sweater' },
    { value: 'blazerAndShirt', label: 'Blazer' },
    { value: 'overall', label: 'Overalls' },
  ],
  outfitDetail: [
    { value: 'none', label: 'No print' },
    { value: 'diamond', label: 'Diamond' },
    { value: 'bear', label: 'Bear' },
    { value: 'pizza', label: 'Pizza' },
    { value: 'deer', label: 'Deer' },
    { value: 'hola', label: 'Hola' },
  ],
  outfitColor: [
    { value: '25557c', label: 'Ink blue' },
    { value: '5199e4', label: 'Sky blue' },
    { value: '65c9ff', label: 'Pool blue' },
    { value: 'ff488e', label: 'Pink' },
    { value: 'ff5c5c', label: 'Coral' },
    { value: 'a7ffc4', label: 'Mint' },
    { value: 'b58143', label: 'Gold' },
    { value: 'ffffff', label: 'White' },
  ],
  backgroundColor: [
    { value: 'd6e3ff', label: 'Cloud blue' },
    { value: 'b6e3f4', label: 'Sky' },
    { value: 'c0aede', label: 'Lilac' },
    { value: 'a7ffc4', label: 'Mint' },
    { value: 'ffdeb5', label: 'Peach' },
  ],
} as const

type ChoiceValue<T extends readonly { value: string }[]> = T[number]['value']

export type ManualAvatarSettings = {
  seed: string
  hairStyle: ChoiceValue<typeof avatarChoices.hairStyle>
  hairColor: ChoiceValue<typeof avatarChoices.hairColor>
  skinTone: ChoiceValue<typeof avatarChoices.skinTone>
  eyes: ChoiceValue<typeof avatarChoices.eyes>
  eyebrows: ChoiceValue<typeof avatarChoices.eyebrows>
  expression: ChoiceValue<typeof avatarChoices.expression>
  accessory: ChoiceValue<typeof avatarChoices.accessory>
  facialHair: ChoiceValue<typeof avatarChoices.facialHair>
  outfit: ChoiceValue<typeof avatarChoices.outfit>
  outfitDetail: ChoiceValue<typeof avatarChoices.outfitDetail>
  outfitColor: ChoiceValue<typeof avatarChoices.outfitColor>
  backgroundColor: ChoiceValue<typeof avatarChoices.backgroundColor>
}
