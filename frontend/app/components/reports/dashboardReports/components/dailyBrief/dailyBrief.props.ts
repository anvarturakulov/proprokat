import { DetailedHTMLProps, HTMLAttributes } from 'react';

export interface DailyBriefProps
  extends DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement> {
  data: any;
}
