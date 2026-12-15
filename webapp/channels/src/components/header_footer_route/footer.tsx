// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import {useIntl} from 'react-intl';
import {useSelector} from 'react-redux';

import {getConfig} from 'mattermost-redux/selectors/entities/general';

import './footer.scss';
import ExternalLink from 'components/external_link';

// Chaeum: the server puts this address back whenever the setting is left empty. This service has its own terms,
// so the link is shown only once the setting points somewhere else.
const UPSTREAM_TERMS = 'https://mattermost.com/pl/terms-of-use/';

// The operator's own mark, shown before the operator's name in the footer.
// eslint-disable-next-line max-len
const OPERATOR_LOGO = 'data:image/png;base64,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';

const Footer = () => {
    const {formatMessage} = useIntl();

    const {AboutLink, PrivacyPolicyLink, TermsOfServiceLink, HelpLink} = useSelector(getConfig);

    // Check if MMEMBED cookie is set and if so, don't show the footer
    if (document.cookie.includes('MMEMBED=1')) {
        return null;
    }

    return (
        <div className='hfroute-footer'>
            <span
                key='footer-copyright'
                className='footer-copyright'
            >
                {`© ${new Date().getFullYear()} Mattermost Inc. · 운영 `}
                <img
                    src={OPERATOR_LOGO}
                    alt=''
                    style={{width: '16px', height: '16px', marginRight: '3px', verticalAlign: 'top'}}
                />
                {'채움에이아이'}
            </span>
            {AboutLink && (
                <ExternalLink
                    key='footer-link-about'
                    className='footer-link'
                    href={AboutLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.about', defaultMessage: 'About'})}
                </ExternalLink>
            )}
            {PrivacyPolicyLink && (
                <ExternalLink
                    key='footer-link-privacy'
                    className='footer-link'
                    href={PrivacyPolicyLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.privacy', defaultMessage: 'Privacy Policy'})}
                </ExternalLink>
            )}
            {TermsOfServiceLink && TermsOfServiceLink !== UPSTREAM_TERMS && (
                <ExternalLink
                    key='footer-link-terms'
                    className='footer-link'
                    href={TermsOfServiceLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.terms', defaultMessage: 'Terms'})}
                </ExternalLink>
            )}
            {HelpLink && (
                <ExternalLink
                    key='footer-link-help'
                    className='footer-link'
                    href={HelpLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.help', defaultMessage: 'Help'})}
                </ExternalLink>
            )}
        </div>
    );
};

export default Footer;
