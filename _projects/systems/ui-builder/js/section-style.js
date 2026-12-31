// Which section style a section can take. A card or outline puts the panel color behind the section,
// which would hide blocks that draw their own boxes on it. Bold turns the theme around, which suits
// words and buttons, not a board, a form or code. Build with AI and the page looks both ask here;
// a person can pick any style.
const BOXES = new Set(['card', 'link_cards', 'stats', 'team', 'faq', 'video', 'embed', 'chat', 'members', 'message_me', 'kanban', 'feedback', 'calendar', 'announcements', 'callout', 'quote']);
const WORDS = new Set(['hero', 'heading', 'text', 'buttons', 'quote', 'keypoints', 'timeline', 'checklist', 'divider', 'stats']);

export class SectionStyle {
  // `style`, or tint where that style doesn't suit blocks of these types.
  static fitting(style, types) {
    if ((style === 'card' || style === 'outline') && types.some((type) => BOXES.has(type))) return 'tint';
    if (style === 'bold' && !types.every((type) => WORDS.has(type))) return 'tint';
    return style;
  }
}
