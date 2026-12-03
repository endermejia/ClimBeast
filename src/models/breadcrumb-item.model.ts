export type RouterCommand = readonly (string | number)[] | string;

export interface BreadcrumbOption {
  caption: string;
  routerLink: RouterCommand;
}

export interface BreadcrumbItem {
  caption: string;
  routerLink: RouterCommand;
  options?: BreadcrumbOption[];
}
