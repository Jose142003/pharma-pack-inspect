export type RootStackParamList = {
  Auth: undefined;
  SplashLoading: undefined;
  Lock: undefined;
  Onboarding: undefined;
  Home: undefined;
  Inspection: undefined;
  History: undefined;
  InspectionDetail: { inspectionId: number };
  Settings: undefined;
  Tutorial: undefined;
  Notes: undefined;
  NoteReport: { inspectionId?: number } | undefined;
  Stats: undefined;
  Subscription: undefined;
  Compare: { idA: number; idB: number };
  Expiring: undefined;
  TeamManagement: undefined;
};
