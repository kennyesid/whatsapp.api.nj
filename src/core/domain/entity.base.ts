export abstract class Entity<T> {
  protected readonly _id: number | undefined;
  protected readonly props: T;

  protected constructor(props: T, id?: number) {
    this._id = id;
    this.props = props;
  }

  get id(): number | undefined {
    return this._id;
  }

  public equals(object?: Entity<T>): boolean {
    if (object === null || object === undefined) {
      return false;
    }
    if (this === object) {
      return true;
    }
    if (this._id === undefined || object._id === undefined) {
      return false;
    }
    return this._id === object._id;
  }
}
