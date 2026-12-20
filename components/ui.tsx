import {clsx,type ClassValue} from 'clsx';
import {twMerge} from 'tailwind-merge';
export const cn=(...inputs:ClassValue[])=>twMerge(clsx(inputs));
export function Button({className,...props}:React.ButtonHTMLAttributes<HTMLButtonElement>){return <button className={cn('btn',className)} {...props}/>;}
export function Card({className,...props}:React.HTMLAttributes<HTMLDivElement>){return <div className={cn('panel',className)} {...props}/>;}
