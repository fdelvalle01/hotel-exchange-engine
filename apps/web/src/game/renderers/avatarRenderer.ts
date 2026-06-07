import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { TILE_WIDTH, TILE_HEIGHT, calculateDepth } from '@hotel-exchange/room-engine';
import type { ClientUser } from '../../types/room.types';

const ROOM_DEBUG = import.meta.env.VITE_ROOM_DEBUG === 'true';

const MY_COLOR = 0xffe040;
const OTHER_COLOR = 0x40b0ff;
const AVATAR_RADIUS = 16;

type AvatarContainer = Container & {
  __entityType?: 'avatar';
};

const labelStyle = new TextStyle({
  fontFamily: 'Courier New',
  fontSize: 11,
  fill: 0xffffff,
  stroke: 0x000000,
  strokeThickness: 3,
  dropShadow: true,
  dropShadowDistance: 1,
  dropShadowAlpha: 0.8,
});

export class AvatarRenderer {
  private readonly containers = new Map<string, AvatarContainer>();

  constructor(private readonly layer: Container) {}

  update(users: Map<string, ClientUser>, mySessionId: string, offsetX: number, offsetY: number): void {
    if (ROOM_DEBUG) {
      console.log(`[RoomDebug] AvatarRenderer.update: ${users.size} user(s), mySession=${mySessionId}`);
    }

    const seen = new Set<string>();

    for (const [sessionId, user] of users) {
      seen.add(sessionId);

      let container = this.containers.get(sessionId);
      if (!container) {
        container = new Container() as AvatarContainer;
        container.__entityType = 'avatar';
        this.containers.set(sessionId, container);
        this.layer.addChild(container);
      }

      this.renderAvatar(container, user, sessionId === mySessionId, offsetX, offsetY);
    }

    for (const [sessionId, container] of this.containers) {
      if (!seen.has(sessionId)) {
        this.layer.removeChild(container);
        container.destroy({ children: true });
        this.containers.delete(sessionId);
      }
    }

    this.layer.sortChildren();
  }

  private renderAvatar(
    container: AvatarContainer,
    user: ClientUser,
    isMe: boolean,
    offsetX: number,
    offsetY: number,
  ): void {
    container.removeChildren();

    const tileTopX = (user.x - user.y) * (TILE_WIDTH / 2) + offsetX;
    const tileTopY = (user.x + user.y) * (TILE_HEIGHT / 2) + offsetY;
    const cx = tileTopX;
    const cy = tileTopY + TILE_HEIGHT / 2;

    container.zIndex = calculateDepth(user.x, user.y);

    if (ROOM_DEBUG) {
      console.log(
        `[RoomDebug] drawing avatar "${user.username}" (${isMe ? 'me' : 'other'})` +
        ` tile(${user.x},${user.y}) screen(${cx.toFixed(0)},${cy.toFixed(0)})`,
      );
    }

    const shadow = new Graphics();
    shadow.lineStyle(0);
    shadow.beginFill(0x000000, 0.3);
    shadow.drawEllipse(0, 0, AVATAR_RADIUS + 2, (AVATAR_RADIUS + 2) * 0.4);
    shadow.endFill();
    shadow.x = cx;
    shadow.y = cy + AVATAR_RADIUS - 4;

    const circle = new Graphics();
    circle.lineStyle(2.5, 0x000000, 0.7);
    circle.beginFill(isMe ? MY_COLOR : OTHER_COLOR, 1.0);
    circle.drawCircle(0, 0, AVATAR_RADIUS);
    circle.endFill();
    circle.x = cx;
    circle.y = cy;

    const pip = new Graphics();
    pip.lineStyle(0);
    pip.beginFill(0xffffff, 0.8);
    pip.drawCircle(0, -(AVATAR_RADIUS - 4), 3);
    pip.endFill();
    pip.x = cx;
    pip.y = cy;

    const label = new Text(user.username, labelStyle);
    label.anchor.set(0.5, 1);
    label.x = cx;
    label.y = cy - AVATAR_RADIUS - 4;

    container.addChild(shadow);
    container.addChild(circle);
    container.addChild(pip);
    container.addChild(label);
  }
}
