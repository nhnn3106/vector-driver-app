// This bridge gives TypeScript a platform-neutral module to resolve.
// Metro selects RouteMap.native.tsx or RouteMap.web.tsx at runtime.
export { default } from './RouteMap.native';
