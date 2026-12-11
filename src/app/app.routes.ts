import { Route, Routes } from '@angular/router';

import {
  adminGuard,
  areaAdminGuard,
  indoorAdminGuard,
  routesetterGuard,
} from '../guard/admin.guard';
import { authGuard } from '../guard/auth.guard';
import { noAuthGuard } from '../guard/no-auth.guard';
import { rootRedirectGuard } from '../guard/root-redirect.guard';
import { unsavedChangesGuard } from '../guard/unsaved-changes.guard';
import { PageNotFoundComponent } from '../pages/marketing/page-not-found';

function withUnsavedChangesGuard(routeList: Routes): Routes {
  return routeList.map((route): Route => {
    const next: Route = { ...route };
    if (next.children) {
      next.children = withUnsavedChangesGuard(next.children);
    }
    if (next.component || next.loadComponent) {
      next.canDeactivate = [...(next.canDeactivate ?? []), unsavedChangesGuard];
    }
    return next;
  });
}

const rawRoutes: Routes = [
  {
    path: 'home',
    canMatch: [authGuard],
    data: { reuse: true },
    loadComponent: () =>
      import('../pages/dashboard/home').then((m) => m.HomeComponent),
  },
  {
    path: 'chat/:roomId',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/chat/chat-redirect').then(
        (m) => m.ChatRedirectComponent,
      ),
  },
  {
    path: 'chat',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/chat/chat-redirect').then(
        (m) => m.ChatRedirectComponent,
      ),
  },
  {
    path: 'merchandising',
    canMatch: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('../pages/merchandising/merchandising').then(
            (m) => m.MerchandisingComponent,
          ),
      },
      {
        path: 'checkout',
        loadComponent: () =>
          import('../pages/merchandising/checkout').then(
            (m) => m.CheckoutComponent,
          ),
      },
    ],
  },
  {
    path: 'order-success',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/merchandising/order-success').then(
        (m) => m.OrderSuccessComponent,
      ),
  },
  {
    path: 'order-failed',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/merchandising/order-failed').then(
        (m) => m.OrderFailedComponent,
      ),
  },
  {
    path: 'login',
    canMatch: [noAuthGuard],
    loadComponent: () =>
      import('../pages/auth/login').then((m) => m.LoginComponent),
  },
  {
    path: 'explore',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/map/explore').then((m) => m.ExploreComponent),
  },
  {
    path: 'profile/config',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/user/user-profile-config').then(
        (m) => m.UserProfileConfigComponent,
      ),
  },
  {
    path: 'profile/:id',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/user/user-profile').then((m) => m.UserProfileComponent),
  },
  {
    path: 'profile',
    pathMatch: 'full',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/user/user-profile').then((m) => m.UserProfileComponent),
  },
  {
    path: 'equipper/:id',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/user/equipper').then((m) => m.EquipperComponent),
  },
  {
    path: 'area',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/area/area-list').then((m) => m.AreaListComponent),
  },
  {
    path: 'area/redirect',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/area/area-redirect').then(
        (m) => m.AreaRedirectComponent,
      ),
  },
  {
    path: 'area/:areaSlug',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/area/area').then((m) => m.AreaComponent),
  },
  {
    path: 'area/:areaSlug/:cragSlug',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/area/crag').then((m) => m.CragComponent),
  },
  {
    path: 'area/:areaSlug/:cragSlug/topo/:id',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/area/outdoor-topo').then((m) => m.OutdoorTopoComponent),
  },
  {
    path: 'area/:areaSlug/:cragSlug/:routeSlug',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../pages/area/outdoor-route').then(
        (m) => m.OutdoorRouteComponent,
      ),
  },
  {
    path: 'indoor',
    canMatch: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('../pages/indoor/indoor-list').then(
            (m) => m.IndoorListComponent,
          ),
      },
      {
        path: ':slug',
        loadComponent: () =>
          import('../pages/indoor/indoor-center').then(
            (m) => m.IndoorCenterComponent,
          ),
      },
      {
        path: ':centerSlug/route/:routeSlug',
        loadComponent: () =>
          import('../pages/indoor/indoor-route').then(
            (m) => m.IndoorRouteComponent,
          ),
      },
      {
        path: ':centerSlug/topo/:id',
        loadComponent: () =>
          import('../pages/indoor/indoor-topo').then(
            (m) => m.IndoorTopoComponent,
          ),
      },
    ],
  },
  // Admin and Equipper routes
  {
    path: 'admin',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/admin').then((m) => m.AdminComponent),
  },
  {
    path: 'admin/unify',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/unify').then((m) => m.AdminUnifyComponent),
  },
  {
    path: 'my-areas',
    canMatch: [areaAdminGuard],
    loadComponent: () =>
      import('../pages/area/my-areas').then((m) => m.MyAreasComponent),
  },
  {
    path: 'my-indoor-centers',
    canMatch: [indoorAdminGuard],
    loadComponent: () =>
      import('../pages/indoor/my-indoor-centers').then(
        (m) => m.MyIndoorCentersComponent,
      ),
  },
  {
    path: 'routesetting',
    canMatch: [routesetterGuard],
    loadComponent: () =>
      import('../pages/indoor/routesetting').then(
        (m) => m.RoutesettingComponent,
      ),
  },
  {
    path: 'admin/users',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/users-list').then(
        (m) => m.AdminUsersListComponent,
      ),
  },
  {
    path: 'admin/equippers',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/equippers-list').then(
        (m) => m.AdminEquippersListComponent,
      ),
  },
  {
    path: 'admin/equipper-requests',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/equipper-requests').then(
        (m) => m.AdminEquipperRequestsComponent,
      ),
  },
  {
    path: 'admin/parkings',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/parkings-list').then(
        (m) => m.AdminParkingsListComponent,
      ),
  },
  {
    path: 'admin/requests',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/area-requests').then(
        (m) => m.AdminAreaRequestsComponent,
      ),
  },
  {
    path: 'admin/orders',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/shop-orders').then(
        (m) => m.AdminShopOrdersComponent,
      ),
  },
  {
    path: 'admin/material-catalog',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/material-catalog').then(
        (m) => m.AdminMaterialCatalogComponent,
      ),
  },
  {
    path: 'admin/material-requests',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/material-requests').then(
        (m) => m.AdminMaterialRequestsComponent,
      ),
  },
  {
    path: 'admin/error-logs',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/error-logs').then(
        (m) => m.AdminErrorLogsComponent,
      ),
  },
  {
    path: 'admin/user-reports',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/user-reports-list').then(
        (m) => m.AdminUserReportsListComponent,
      ),
  },
  {
    path: 'admin/comment-reports',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/comment-reports').then(
        (m) => m.AdminCommentReportsComponent,
      ),
  },
  {
    path: 'admin/indoor-admin-requests',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/indoor-admin-requests').then(
        (m) => m.AdminIndoorAdminRequestsComponent,
      ),
  },
  {
    path: 'admin/routesetter-requests',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/routesetter-requests').then(
        (m) => m.AdminRoutesetterRequestsComponent,
      ),
  },
  {
    path: 'admin/area-funds',
    canMatch: [adminGuard],
    loadComponent: () =>
      import('../pages/admin/area-funds').then(
        (m) => m.AdminAreaFundsComponent,
      ),
  },
  // Legal and policy routes
  {
    path: 'terms',
    loadComponent: () =>
      import('../pages/legal/legal').then((m) => m.LegalComponent),
  },
  {
    path: 'privacy',
    loadComponent: () =>
      import('../pages/legal/legal').then((m) => m.LegalComponent),
  },
  {
    path: 'cookies',
    loadComponent: () =>
      import('../pages/legal/legal').then((m) => m.LegalComponent),
  },
  {
    path: 'legal',
    loadComponent: () =>
      import('../pages/legal/legal').then((m) => m.LegalComponent),
  },
  // Public landing page
  {
    path: 'info',
    loadComponent: () =>
      import('../pages/marketing/landing').then((m) => m.LandingComponent),
  },
  // Root route: SSR renders landing for SEO; browser redirects to /home or /info
  {
    path: '',
    pathMatch: 'full',
    canActivate: [rootRedirectGuard],
    loadComponent: () =>
      import('../pages/marketing/landing').then((m) => m.LandingComponent),
  },
  {
    path: 'page-not-found',
    component: PageNotFoundComponent,
  },
  {
    path: '**',
    component: PageNotFoundComponent,
  },
];

export const routes: Routes = withUnsavedChangesGuard(rawRoutes);
