// pdfmake 0.3 ships no types; only the browser build's surface that storyPdf.ts uses.
declare module "pdfmake/build/pdfmake" {
  const pdfMake: {
    addVirtualFileSystem(vfs: Record<string, string>): void;
    addFontContainer(container: unknown): void;
    createPdf(definition: unknown): { getBuffer(): Promise<ArrayLike<number> & ArrayBufferLike> };
  };
  export default pdfMake;
}
declare module "pdfmake/build/vfs_fonts" {
  const vfs: Record<string, string>;
  export default vfs;
}
declare module "pdfmake/build/standard-fonts/Courier" {
  const container: unknown;
  export default container;
}
