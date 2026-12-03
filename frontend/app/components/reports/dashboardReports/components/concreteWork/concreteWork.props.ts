import { DetailedHTMLProps, HTMLAttributes } from 'react';

export interface ConcreteWorkProps
  extends DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement> {
  data: any;
}
