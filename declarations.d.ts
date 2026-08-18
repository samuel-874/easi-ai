declare module 'react-test-renderer' {
  export interface ReactTestInstance {
    type: any;
    props: { [propName: string]: any };
    parent: ReactTestInstance | null;
    children: Array<ReactTestInstance | string>;
    find(predicate: (node: ReactTestInstance) => boolean): ReactTestInstance;
    findByType(type: any): ReactTestInstance;
    findByProps(props: { [propName: string]: any }): ReactTestInstance;
    findAll(predicate: (node: ReactTestInstance) => boolean, options?: { deep: boolean }): ReactTestInstance[];
    findAllByType(type: any, options?: { deep: boolean }): ReactTestInstance[];
    findAllByProps(props: { [propName: string]: any }, options?: { deep: boolean }): ReactTestInstance[];
  }

  export interface ReactTestRenderer {
    toJSON(): any;
    toTree(): any;
    unmount(nextElement?: any): void;
    update(nextElement: any): void;
    getInstance(): any;
    root: ReactTestInstance;
  }

  export function create(nextElement: any, options?: any): ReactTestRenderer;
  export function act(callback: () => Promise<void> | void): Promise<void> | void;
}
