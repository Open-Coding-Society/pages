import GameControl from '@assets/js/GameEnginev1.1/essentials/GameControl.js';
import Player from '@assets/js/GameEnginev1.1/essentials/Player.js';
import Npc from '@assets/js/GameEnginev1.1/essentials/Npc.js';

class SyllabusGuide extends Npc {
  handleClick() {
    this.interact();
  }
}

class SyllabusExplorer {
  static displayName = 'Open Coding Society courses';

  constructor(gameEnv) {
    const root = gameEnv.gameContainer.closest('[data-ocs-home]');
    this.root = root;
    this.control = gameEnv.gameControl;
    this.resumeAfterSyllabus = false;
    root.addEventListener('ocs:syllabus-opened', this.onSyllabusOpened);
    root.addEventListener('ocs:syllabus-closed', this.onSyllabusClosed);
    const path = gameEnv.path;
    const width = gameEnv.innerWidth;
    const height = gameEnv.innerHeight;
    const facing = { row: 0, start: 0, columns: 1 };
    const courses = [...root.querySelectorAll('[data-syllabus]')];
    const columns = width < 480 ? 2 : 4;

    this.classes = [{
      class: Player,
      data: {
        id: 'ocs-course-explorer',
        greeting: false,
        src: path + '/images/projects/cs-pathway/player/minimalist.png',
        SCALE_FACTOR: 5,
        STEP_FACTOR: 900,
        ANIMATION_FPS: 8,
        INIT_POSITION: { x: width * 0.1, y: height * 0.65 },
        pixels: { height: 1024, width: 1024 },
        orientation: { rows: 2, columns: 2 },
        down: facing,
        downRight: { ...facing, rotate: Math.PI / 16 },
        downLeft: { ...facing, rotate: -Math.PI / 16 },
        left: { row: 1, start: 0, columns: 1, mirror: true },
        right: { row: 1, start: 0, columns: 1 },
        up: { row: 0, start: 1, columns: 1 },
        upLeft: { row: 1, start: 0, columns: 1, mirror: true, rotate: Math.PI / 16 },
        upRight: { row: 1, start: 0, columns: 1, rotate: -Math.PI / 16 },
        hitbox: { widthPercentage: 0.4, heightPercentage: 0.4 },
        keypress: { up: 87, left: 65, down: 83, right: 68, interact: 69 },
        touchOptions: { interactLabel: 'e', position: 'left' },
      },
    }, ...courses.map((course, index) => ({
      class: SyllabusGuide,
      data: {
        id: course.dataset.syllabus.toUpperCase(),
        greeting: course.dataset.courseTitle,
        src: `${path}/images/projects/cs-pathway/courses/${course.dataset.syllabus}.png`,
        SCALE_FACTOR: 5,
        ANIMATION_RATE: 8,
        INIT_POSITION: {
          x: width * (0.12 + (index % columns) * (columns === 2 ? 0.5 : 0.22)),
          y: height * (0.16 + Math.floor(index / columns) * 0.3),
        },
        orientation: { rows: 1, columns: 1 },
        down: facing,
        up: facing,
        left: facing,
        right: facing,
        hitbox: { widthPercentage: 0.05, heightPercentage: 0.05 },
        interactDistance: Math.min(100, width * 0.2),
        interact() {
          if (gameEnv.gameControl.isPaused) return;
          root.dispatchEvent(new CustomEvent('ocs:course-syllabus', {
            detail: { code: course.dataset.syllabus },
          }));
          // Npc normally clears this after an active frame; the dialog pauses it.
          this.isInteracting = false;
        },
      },
    }))];
  }

  onSyllabusOpened = () => {
    this.resumeAfterSyllabus = !this.control.isPaused;
    if (this.resumeAfterSyllabus) this.control.pause();
  };

  onSyllabusClosed = () => {
    if (this.resumeAfterSyllabus) this.control.resume();
    this.resumeAfterSyllabus = false;
  };

  destroy() {
    this.root.removeEventListener('ocs:syllabus-opened', this.onSyllabusOpened);
    this.root.removeEventListener('ocs:syllabus-closed', this.onSyllabusClosed);
  }
}

export const gameLevelClasses = [SyllabusExplorer];
export { GameControl };
