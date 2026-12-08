// Style presets + prompt builder for the "Image Generation" export tab — lets the user pick
// a visual style/color/content options, then opens ChatGPT with a ready-made prompt to
// generate the roadmap poster externally (see ExportPreviewModal.jsx's "Generate di ChatGPT").

export const STYLE_PRESETS = {
  retro: {
    id: 'retro',
    name: 'Retro',
    swatch: 'from-[#F4A340] to-[#8B3A2A]',
    description: 'Gaya poster perjalanan era 70-an, warna hangat pudar',
    promptFragment:
      'retro 1970s travel poster illustration, warm muted color palette, bold flat shapes, halftone grain texture, vintage typography feel'
  },
  playful: {
    id: 'playful',
    name: 'Playful',
    swatch: 'from-[#60A5FA] to-[#F472B6]',
    description: 'Ilustrasi ceria, bentuk membulat, warna cerah',
    promptFragment:
      'playful cartoon illustration, rounded friendly shapes, bright saturated colors, cheerful doodle-style infographic, kids-book energy'
  },
  colorful: {
    id: 'colorful',
    name: 'Colorful',
    swatch: 'from-[#F59E0B] via-[#EC4899] to-[#3B82F6]',
    description: 'Palet warna-warni kontras tinggi, energik',
    promptFragment:
      'vibrant multicolor gradient illustration, high contrast rainbow palette, dynamic energetic composition, modern flat design poster'
  },
  aesthetic: {
    id: 'aesthetic',
    name: 'Aesthetic',
    swatch: 'from-[#F5F3FF] to-[#9CA3AF]',
    description: 'Minimalis bersih, palet lembut, tipografi rapi',
    promptFragment:
      'minimalist aesthetic poster design, soft muted pastel palette, clean generous whitespace, elegant modern sans-serif composition'
  },
  clay: {
    id: 'clay',
    name: 'Clay',
    swatch: 'from-[#FBCFE8] to-[#C2410C]',
    description: 'Gaya claymation, tekstur tanah liat lembut',
    promptFragment:
      'soft claymation 3D-sculpted illustration, matte clay texture, rounded tactile forms, warm studio lighting, stop-motion handcrafted feel'
  },
  threeD: {
    id: 'threeD',
    name: '3D Render',
    swatch: 'from-[#93C5FD] to-[#1E3A8A]',
    description: 'Render 3D bersih, gaya isometrik modern',
    promptFragment:
      'clean 3D render illustration, isometric low-poly or soft-shaded 3D scene, subtle ambient occlusion, product-render studio lighting'
  },
  cheerful: {
    id: 'cheerful',
    name: 'Cheerful',
    swatch: 'from-[#FDE68A] to-[#F472B6]',
    description: 'Ceria meriah, warna permen, penuh confetti',
    promptFragment:
      'bright cheerful confetti-doodle illustration, bouncy hand-drawn shapes, candy color palette, celebratory sticker-book energy'
  },
  papercraft: {
    id: 'papercraft',
    name: 'Papercraft',
    swatch: 'from-[#FAF5EA] to-[#22A06B]',
    description: 'Diorama potongan kertas berlapis, tekstur karton dan bayangan taktil',
    promptFragment:
      'layered papercut diorama illustration, handcrafted cut-paper craft layers, crisp depth shadows, warm cardstock texture, tactile storybook infographic poster'
  }
};

// Comprehensive prompt for pasting into external AI image tools (ChatGPT/Gemini/Midjourney/etc.) —
// no truncation, leans on richer descriptive language external tools handle well.
export function buildExternalPrompt(roadmap, styleId, accentColor, options = {}) {
  const { includeDescriptions = false, includeTasks = false } = options;
  const style = STYLE_PRESETS[styleId] || STYLE_PRESETS.aesthetic;
  const steps = roadmap.steps || [];
  const milestoneList = steps
    .map((s, i) => {
      let block = `${i + 1}. ${(s.title || '').trim()}`;
      if (includeDescriptions && s.description) block += `\n   ${s.description.trim()}`;
      if (includeTasks && (s.tasks || []).length > 0) {
        block += `\n${s.tasks.map((t) => `   [ ] ${t.text}`).join('\n')}`;
      }
      return block;
    })
    .join('\n');

  const checklistInstruction = includeTasks
    ? ' Render each milestone with its checklist items as small checkbox-style bullet points beside it.'
    : '';

  return [
    `Create an A3 landscape infographic roadmap poster titled "${roadmap.title || 'Roadmap'}".`,
    roadmap.summary ? `Context: ${roadmap.summary}` : '',
    `The poster must show a clear ordered path of ${steps.length} numbered milestones, each clearly labeled and easy to read, in this exact order:\n${milestoneList}`,
    `The path ends at a prominent finish line / goal marker labeled "${roadmap.finishLine || roadmap.title || 'Goal'}".`,
    `Dominant color palette centered around ${accentColor}, used consistently across the poster's accents, path, and milestone markers.`,
    `Visual style: ${style.promptFragment}.`,
    `Composition: wide A3 landscape aspect ratio, generous margins, a clear visual hierarchy from title to path to finish line, numbered milestones that read in order at a glance.${checklistInstruction}`,
    'Quality requirements: clean legible typography, no spelling errors, no random text artifacts, no watermark, no logo, high quality poster-grade composition suitable for printing.'
  ].filter(Boolean).join('\n\n');
}
