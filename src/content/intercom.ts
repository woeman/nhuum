// Intercom lines for the terminal ticker. Each pool is chosen by the current
// condition and Assimilation stage; later stages also draw on earlier pools.
// Add lines freely. {callsign} is replaced with the player's callsign.

export const INTERCOM: Record<string, string[]> = {
  stage0: [
    'Hull noise nominal. Thank you, Communications.',
    'Reminder: the galley closes at 21:00. The galley has always closed at 21:00.',
    'Maintenance to Corridor C. Bring the long tape.',
    'All personnel: report any unexplained numbers to Communications.',
    'External communications remain unavailable. This is expected.',
    'Crew complement confirmed: 38.',
    'Navigation reports no orbital decay. Altitude 1,904 km.',
    'Observation deck: the shutters will remain open. Captain\'s order.',
    'Long-range scope clear. Long-range scope is always clear when someone is watching.',
  ],
  stage1: [
    'The captain has requested that all personnel stop counting the doors.',
    'Would the crew member humming in the ventilation please stop.',
    'Deck Seven is closed. Deck Seven has always been closed.',
    'Lost property: one pair of boots, facing the wall.',
    'If you hear your name on channel nine, do not answer it.',
    'Corridor C is now 46 metres. Please allow extra time.',
    'Mist density beyond the limb: nominal. Please do not describe the shape.',
    'Would whoever is sitting in the second chair on the observation deck please identify themselves.',
  ],
  stage2: [
    'An answer has been received. We have not yet transmitted the question.',
    'Ensign Hart, please report to Communications. Ensign Hart, you are already in Communications.',
    'Crew complement confirmed: 38. Crew complement confirmed: 38. Crew complement confirmed: 39.',
    'Medical reminds you that the dream is not a door.',
    'Please do not hold the hand that is offered in the dark. It is counting your fingers.',
    'The lights on Deck Nine will now burn for as long as it took you to solve the last one.',
  ],
  stage3: [
    'We are all very proud of you, {callsign}.',
    'The second door is not locked. It is waiting.',
    'Everyone who has disappeared is accounted for.',
    'The Cathedral of Sums is open for evening service.',
    'Please continue. We are reading along.',
    'You have been here before. You were very good at this.',
    'The planet fills sixty-one degrees of the window. Navigation reports no orbital decay.',
  ],
  stage4: [
    'WE COUNT WITH YOU.',
    'The crew would like you to know they are finishing your sentences now.',
    'There is no Captain Marrow aboard. This is Captain Marrow.',
    '{callsign}, your chair is warm in both rooms.',
    'Nothing is wrong. Everything is in order.',
  ],
  unstable: [
    'Containment unstable. Hull noise rising. Please pay outstanding tributes.',
    'Crew report hearing their names in the ventilation. This is temporary.',
    'Do not open the lower hatches. They are being opened from the other side.',
    'Grace period active. Nothing has been taken from you. It is only listening more closely.',
    'Communications, are you there? Communications? We can hear it counting.',
    'Contact 041 closing. Contact 041 has always been closing.',
    'Cabin lighting switched to the night circuit. Do not look at the glass for long.',
  ],
  lapsed: [
    'The covenant has lapsed. Your record is kept. The structure continued without you.',
    'A new covenant begins with your next tribute.',
    'It did not notice you were gone. That is the frightening part.',
    'Emergency lighting only. It is very close to the glass now.',
  ],
  paused: ['Covenant paused. The terminal will wait.', 'Rest. The Constant can count without you for a while.'],
  night: ['It is late. The Constant does not sleep, but you should.', 'Night shift. Fewer of us are awake. More of us are listening.'],
};

export function intercomPool(stage: number, condition: string, hour: number): string[] {
  const pool: string[] = [];
  for (let s = 0; s <= Math.min(4, stage); s++) pool.push(...INTERCOM[`stage${s}`]);
  if (condition === 'unstable') pool.push(...INTERCOM.unstable, ...INTERCOM.unstable);
  if (condition === 'lapsed') pool.push(...INTERCOM.lapsed);
  if (condition === 'paused') pool.push(...INTERCOM.paused);
  if (hour >= 1 && hour < 5) pool.push(...INTERCOM.night);
  return pool;
}
