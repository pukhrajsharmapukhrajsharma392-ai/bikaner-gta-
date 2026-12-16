declare module 'yuka' {
  export class Vector3 {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    copy(v: Vector3): this;
    distanceTo(v: Vector3): number;
  }

  export class GameEntity {
    name: string;
    position: Vector3;
    maxSpeed: number;
    constructor();
    update(delta: number): this;
  }

  export class State<T extends GameEntity = GameEntity> {
    enter(owner: T): void;
    execute(owner: T): void;
    exit(owner: T): void;
  }

  export class StateMachine<T extends GameEntity = GameEntity> {
    owner: T;
    currentState: State<T> | null;
    previousState: State<T> | null;
    constructor(owner: T);
    add(id: string, state: State<T>): this;
    remove(id: string): this;
    get(id: string): State<T> | undefined;
    update(): this;
    changeTo(id: string): this;
    revert(): this;
    in(id: string): boolean;
  }

  export class EntityManager {
    entities: GameEntity[];
    add(entity: GameEntity): this;
    remove(entity: GameEntity): this;
    update(delta: number): this;
  }
}
