import { DetailedHTMLProps, HTMLAttributes } from 'react';

export interface WorkAttendanceProps
  extends DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement> {
  data: any;
}
